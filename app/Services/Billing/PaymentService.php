<?php

namespace App\Services\Billing;

use App\Enums\InvoiceStatus;
use App\Enums\PaymentMethod;
use App\Enums\SettingsTab;
use App\Enums\SubscriberStatus;
use App\Enums\TransactionStatus;
use App\Models\DisconnectionLog;
use App\Models\Invoice;
use App\Models\Subscriber;
use App\Models\Transaction;
use App\Models\User;
use App\Services\SettingsManager;
use App\Services\Subscribers\MikrotikPppoeService;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class PaymentService
{
    public function __construct(
        public BillingService $billingService,
        public SettingsManager $settingsManager,
        public MikrotikPppoeService $pppoeService,
    ) {}

    /**
     * Record a subscriber payment, apply it to the target or oldest open SOA,
     * credit any overpayment to the subscriber's advance wallet, and auto-reconnect
     * suspended subscribers when overdue balance reaches zero.
     *
     * @return array{transaction: Transaction, auto_reconnected: bool, reconnect_message: string|null}
     */
    public function recordPayment(
        Subscriber $subscriber,
        float $amount,
        PaymentMethod $paymentMethod,
        ?User $collectedBy = null,
        ?Invoice $invoice = null,
        ?string $referenceNumber = null,
        ?Carbon $paidAt = null,
        ?string $notes = null,
    ): array {
        $normalizedAmount = round(max(0.01, $amount), 2);

        $transaction = DB::transaction(function () use (
            $subscriber,
            $normalizedAmount,
            $paymentMethod,
            $collectedBy,
            $invoice,
            $referenceNumber,
            $paidAt,
            $notes,
        ): Transaction {
            $targetInvoice = $invoice;

            if ($targetInvoice === null) {
                $targetInvoice = Invoice::query()
                    ->where('subscriber_id', $subscriber->id)
                    ->whereIn('status', [
                        InvoiceStatus::Overdue->value,
                        InvoiceStatus::PartiallyPaid->value,
                        InvoiceStatus::Unpaid->value,
                    ])
                    ->where('balance_due', '>', 0)
                    ->orderBy('due_date')
                    ->orderBy('id')
                    ->first();
            }

            $appliedToInvoice = 0.0;

            if ($targetInvoice !== null && $targetInvoice->status->isOpen()) {
                $appliedToInvoice = round(min($normalizedAmount, (float) $targetInvoice->balance_due), 2);
            }

            $creditedToWallet = round(max(0.0, $normalizedAmount - $appliedToInvoice), 2);

            $transaction = Transaction::query()->create([
                'tenant_id' => $subscriber->tenant_id,
                'receipt_number' => Transaction::nextReceiptNumber(),
                'reference_number' => $referenceNumber !== null && trim($referenceNumber) !== ''
                    ? trim($referenceNumber)
                    : null,
                'subscriber_id' => $subscriber->id,
                'invoice_id' => $targetInvoice?->id,
                'collected_by_user_id' => $collectedBy?->id,
                'payment_method' => $paymentMethod,
                'amount' => $normalizedAmount,
                'applied_to_invoice_amount' => $appliedToInvoice,
                'credited_to_wallet_amount' => $creditedToWallet,
                'paid_at' => $paidAt ?? now(),
                'status' => TransactionStatus::Posted,
                'notes' => $notes !== null && trim($notes) !== '' ? trim($notes) : null,
            ]);

            if ($targetInvoice !== null && $appliedToInvoice > 0) {
                $nextPaid = round((float) $targetInvoice->amount_paid + $appliedToInvoice, 2);
                $nextBalance = max(0.0, round((float) $targetInvoice->total_amount - $nextPaid, 2));

                if ($nextBalance <= 0.009) {
                    $nextStatus = InvoiceStatus::Paid;
                } elseif ($targetInvoice->due_date->copy()->startOfDay()->lt(today())) {
                    $nextStatus = InvoiceStatus::Overdue;
                } else {
                    $nextStatus = InvoiceStatus::PartiallyPaid;
                }

                $targetInvoice->update([
                    'amount_paid' => $nextPaid,
                    'balance_due' => $nextBalance,
                    'status' => $nextStatus,
                    'paid_at' => $nextStatus === InvoiceStatus::Paid ? now() : null,
                ]);
            }

            if ($creditedToWallet > 0) {
                $subscriber->refresh();
                $subscriber->update([
                    'credit_balance' => round((float) $subscriber->credit_balance + $creditedToWallet, 2),
                ]);
            }

            $this->billingService->syncSubscriberBalance($subscriber);

            return $transaction;
        });

        $autoReconnected = false;
        $reconnectMessage = null;

        $subscriberSettings = $this->settingsManager->all()[SettingsTab::Subscribers->value] ?? [];
        $autoReconnectEnabled = (bool) ($subscriberSettings['auto_reconnect_on_payment'] ?? true);

        $subscriber->refresh();

        if ($autoReconnectEnabled && $subscriber->status === SubscriberStatus::Suspended) {
            $hasRemainingOverdue = Invoice::query()
                ->where('subscriber_id', $subscriber->id)
                ->where('status', InvoiceStatus::Overdue->value)
                ->where('balance_due', '>', 0)
                ->exists();

            if (! $hasRemainingOverdue) {
                $subscriber->update([
                    'status' => SubscriberStatus::Active,
                    'suspension_mode' => null,
                    'suspended_profile_name' => null,
                    'suspended_reason' => null,
                    'suspended_at' => null,
                ]);

                $syncResult = $this->pppoeService->syncSubscriber(
                    subscriber: $subscriber,
                    kickActiveSession: true,
                );

                $subscriber->loadMissing('internetPlan');

                DisconnectionLog::query()->create([
                    'tenant_id' => $subscriber->tenant_id,
                    'subscriber_id' => $subscriber->id,
                    'mikrotik_router_id' => $subscriber->mikrotik_router_id,
                    'invoice_id' => $transaction->invoice_id,
                    'triggered_by_user_id' => $collectedBy?->id,
                    'action' => 'reconnected_payment',
                    'trigger_source' => 'payment',
                    'suspension_mode' => null,
                    'profile_applied' => $subscriber->internetPlan?->mikrotik_profile_name,
                    'router_synced' => $syncResult['synced'],
                    'message' => $syncResult['message'],
                ]);

                $autoReconnected = true;
                $reconnectMessage = $syncResult['synced']
                    ? 'Subscriber automatically reconnected on MikroTik.'
                    : $syncResult['message'];
            }
        }

        return [
            'transaction' => $transaction->load(['subscriber', 'invoice', 'collectedBy']),
            'auto_reconnected' => $autoReconnected,
            'reconnect_message' => $reconnectMessage,
        ];
    }

    /**
     * Void a posted transaction, reversing its invoice application and wallet credit cleanly.
     */
    public function voidTransaction(
        Transaction $transaction,
        ?User $actor = null,
        ?string $reason = null,
    ): Transaction {
        return DB::transaction(function () use ($transaction, $actor, $reason): Transaction {
            if ($transaction->status === TransactionStatus::Voided) {
                return $transaction;
            }

            $transaction->loadMissing(['invoice', 'subscriber']);

            $transaction->update([
                'status' => TransactionStatus::Voided,
                'voided_at' => now(),
                'voided_by_user_id' => $actor?->id,
                'void_reason' => $reason !== null && trim($reason) !== '' ? trim($reason) : null,
            ]);

            $invoice = $transaction->invoice;
            $applied = (float) $transaction->applied_to_invoice_amount;

            if ($invoice !== null && $applied > 0 && $invoice->status !== InvoiceStatus::Void) {
                $nextPaid = max(0.0, round((float) $invoice->amount_paid - $applied, 2));
                $nextBalance = max(0.0, round((float) $invoice->total_amount - $nextPaid, 2));

                if ($nextBalance <= 0.009) {
                    $nextStatus = InvoiceStatus::Paid;
                } elseif ($invoice->due_date->copy()->startOfDay()->lt(today())) {
                    $nextStatus = InvoiceStatus::Overdue;
                } elseif ($nextPaid > 0) {
                    $nextStatus = InvoiceStatus::PartiallyPaid;
                } else {
                    $nextStatus = InvoiceStatus::Unpaid;
                }

                $invoice->update([
                    'amount_paid' => $nextPaid,
                    'balance_due' => $nextBalance,
                    'status' => $nextStatus,
                    'paid_at' => $nextStatus === InvoiceStatus::Paid ? $invoice->paid_at : null,
                ]);
            }

            $subscriber = $transaction->subscriber;
            $credited = (float) $transaction->credited_to_wallet_amount;

            if ($subscriber !== null) {
                if ($credited > 0) {
                    $subscriber->update([
                        'credit_balance' => max(0.0, round((float) $subscriber->credit_balance - $credited, 2)),
                    ]);
                }

                $this->billingService->syncSubscriberBalance($subscriber);
            }

            return $transaction->fresh(['subscriber', 'invoice', 'collectedBy', 'voidedBy']) ?? $transaction;
        });
    }
}
