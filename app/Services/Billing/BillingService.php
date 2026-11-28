<?php

namespace App\Services\Billing;

use App\Enums\InvoiceItemType;
use App\Enums\InvoiceStatus;
use App\Enums\SettingsTab;
use App\Enums\SubscriberBillingType;
use App\Enums\SubscriberStatus;
use App\Enums\SuspensionMode;
use App\Models\DisconnectionLog;
use App\Models\Invoice;
use App\Models\InvoiceItem;
use App\Models\Subscriber;
use App\Models\User;
use App\Services\SettingsManager;
use App\Services\Subscribers\MikrotikPppoeService;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class BillingService
{
    public function __construct(
        public SettingsManager $settingsManager,
        public MikrotikPppoeService $pppoeService,
    ) {}

    /**
     * Generate Prepaid recurring Statements of Account for eligible Active Paid subscribers
     * whose next billing due date falls within `billing_generation_days_before_due`.
     *
     * @return array{generated_count: int, auto_paid_by_credit_count: int, skipped_count: int}
     */
    public function generateDueStatements(?Carbon $asOfDate = null, ?int $routerId = null): array
    {
        $asOf = ($asOfDate !== null ? $asOfDate->copy() : Carbon::now())->startOfDay();
        $billing = $this->billingSettings();

        $daysBeforeDue = max(0, (int) ($billing['billing_generation_days_before_due'] ?? 7));
        $invoicePrefix = (string) ($billing['invoice_prefix'] ?? 'SOA-');
        $taxRate = (float) ($billing['tax_rate_percent'] ?? 0);
        $taxInclusive = (bool) ($billing['tax_inclusive'] ?? false);

        $windowEnd = $asOf->copy()->addDays($daysBeforeDue);

        $subscribers = Subscriber::query()
            ->with('internetPlan')
            ->where('status', SubscriberStatus::Active->value)
            ->where('billing_type', SubscriberBillingType::Paid->value)
            ->whereNotNull('billing_day')
            ->when($routerId !== null, static fn ($q) => $q->where('mikrotik_router_id', $routerId))
            ->get();

        $generatedCount = 0;
        $autoPaidCount = 0;
        $skippedCount = 0;

        foreach ($subscribers as $subscriber) {
            $monthlyFee = $subscriber->effectiveMonthlyFee();

            if ($monthlyFee <= 0 || $subscriber->billing_day === null) {
                $skippedCount++;

                continue;
            }

            $dueDate = $this->resolveUpcomingDueDate($asOf, $windowEnd, $subscriber->billing_day);

            if ($dueDate === null) {
                $skippedCount++;

                continue;
            }

            $periodStart = $dueDate->copy();
            $periodEnd = $dueDate->copy()->addMonthNoOverflow()->subDay();

            $alreadyBilled = Invoice::query()
                ->where('subscriber_id', $subscriber->id)
                ->where('is_recurring', true)
                ->where('status', '!=', InvoiceStatus::Void->value)
                ->whereDate('billing_period_start', $periodStart->toDateString())
                ->exists();

            if ($alreadyBilled) {
                $skippedCount++;

                continue;
            }

            $invoice = DB::transaction(function () use (
                $subscriber,
                $invoicePrefix,
                $asOf,
                $dueDate,
                $periodStart,
                $periodEnd,
                $monthlyFee,
                $taxRate,
                $taxInclusive,
            ): Invoice {
                $planLabel = $subscriber->internetPlan !== null
                    ? $subscriber->internetPlan->name
                    : 'Monthly Internet Service';

                $invoice = Invoice::query()->create([
                    'tenant_id' => $subscriber->tenant_id,
                    'invoice_number' => Invoice::nextInvoiceNumber($invoicePrefix),
                    'subscriber_id' => $subscriber->id,
                    'mikrotik_router_id' => $subscriber->mikrotik_router_id,
                    'billing_period_start' => $periodStart->toDateString(),
                    'billing_period_end' => $periodEnd->toDateString(),
                    'issue_date' => $asOf->toDateString(),
                    'due_date' => $dueDate->toDateString(),
                    'status' => InvoiceStatus::Unpaid,
                    'is_recurring' => true,
                ]);

                InvoiceItem::query()->create([
                    'invoice_id' => $invoice->id,
                    'type' => InvoiceItemType::PlanCharge,
                    'description' => sprintf(
                        '%s (%s – %s)',
                        $planLabel,
                        $periodStart->format('M d, Y'),
                        $periodEnd->format('M d, Y'),
                    ),
                    'quantity' => 1,
                    'unit_price' => $monthlyFee,
                    'amount' => $monthlyFee,
                ]);

                $this->recalculateInvoice($invoice, $taxRate, $taxInclusive, $asOf);

                $subscriber->refresh();
                $availableCredit = (float) $subscriber->credit_balance;

                if ($availableCredit > 0 && (float) $invoice->balance_due > 0) {
                    $creditToApply = round(min($availableCredit, (float) $invoice->balance_due), 2);

                    if ($creditToApply > 0) {
                        InvoiceItem::query()->create([
                            'invoice_id' => $invoice->id,
                            'type' => InvoiceItemType::CreditApplied,
                            'description' => 'Advance Wallet Credit Applied',
                            'quantity' => 1,
                            'unit_price' => $creditToApply,
                            'amount' => -$creditToApply,
                        ]);

                        $subscriber->update([
                            'credit_balance' => round($availableCredit - $creditToApply, 2),
                        ]);

                        $this->recalculateInvoice($invoice, $taxRate, $taxInclusive, $asOf);
                    }
                }

                $this->syncSubscriberBalance($subscriber);

                return $invoice;
            });

            $generatedCount++;

            if ($invoice->status === InvoiceStatus::Paid) {
                $autoPaidCount++;
            }
        }

        return [
            'generated_count' => $generatedCount,
            'auto_paid_by_credit_count' => $autoPaidCount,
            'skipped_count' => $skippedCount,
        ];
    }

    /**
     * Create a manual or one-off invoice (e.g. Installation Fee, Replacement ONU, Custom SOA).
     *
     * @param  list<array{type: string, description: string, quantity: float|int, unit_price: float|int}>  $items
     */
    public function createManualInvoice(
        Subscriber $subscriber,
        array $items,
        string $issueDate,
        string $dueDate,
        ?string $periodStart = null,
        ?string $periodEnd = null,
        ?string $notes = null,
        bool $applyAvailableCredit = true,
    ): Invoice {
        $billing = $this->billingSettings();
        $invoicePrefix = (string) ($billing['invoice_prefix'] ?? 'SOA-');
        $taxRate = (float) ($billing['tax_rate_percent'] ?? 0);
        $taxInclusive = (bool) ($billing['tax_inclusive'] ?? false);

        return DB::transaction(function () use (
            $subscriber,
            $items,
            $issueDate,
            $dueDate,
            $periodStart,
            $periodEnd,
            $notes,
            $applyAvailableCredit,
            $invoicePrefix,
            $taxRate,
            $taxInclusive,
        ): Invoice {
            $invoice = Invoice::query()->create([
                'tenant_id' => $subscriber->tenant_id,
                'invoice_number' => Invoice::nextInvoiceNumber($invoicePrefix),
                'subscriber_id' => $subscriber->id,
                'mikrotik_router_id' => $subscriber->mikrotik_router_id,
                'billing_period_start' => $periodStart,
                'billing_period_end' => $periodEnd,
                'issue_date' => $issueDate,
                'due_date' => $dueDate,
                'status' => InvoiceStatus::Unpaid,
                'is_recurring' => false,
                'notes' => $notes,
            ]);

            foreach ($items as $itemData) {
                $type = InvoiceItemType::from($itemData['type']);
                $qty = max(0.01, (float) $itemData['quantity']);
                $unitPrice = max(0, (float) $itemData['unit_price']);
                $lineTotal = round($qty * $unitPrice, 2);
                $signedAmount = $type->isDeduction() ? -$lineTotal : $lineTotal;

                InvoiceItem::query()->create([
                    'invoice_id' => $invoice->id,
                    'type' => $type,
                    'description' => trim($itemData['description']),
                    'quantity' => $qty,
                    'unit_price' => $unitPrice,
                    'amount' => $signedAmount,
                ]);
            }

            $this->recalculateInvoice($invoice, $taxRate, $taxInclusive);

            if ($applyAvailableCredit) {
                $subscriber->refresh();
                $availableCredit = (float) $subscriber->credit_balance;

                if ($availableCredit > 0 && (float) $invoice->balance_due > 0) {
                    $creditToApply = round(min($availableCredit, (float) $invoice->balance_due), 2);

                    if ($creditToApply > 0) {
                        InvoiceItem::query()->create([
                            'invoice_id' => $invoice->id,
                            'type' => InvoiceItemType::CreditApplied,
                            'description' => 'Advance Wallet Credit Applied',
                            'quantity' => 1,
                            'unit_price' => $creditToApply,
                            'amount' => -$creditToApply,
                        ]);

                        $subscriber->update([
                            'credit_balance' => round($availableCredit - $creditToApply, 2),
                        ]);

                        $this->recalculateInvoice($invoice, $taxRate, $taxInclusive);
                    }
                }
            }

            $this->syncSubscriberBalance($subscriber);

            return $invoice->load('items');
        });
    }

    /**
     * Append a rebate, discount, or extra charge line item to an open SOA and recalculate totals.
     */
    public function addLineItem(
        Invoice $invoice,
        InvoiceItemType $type,
        string $description,
        float $quantity,
        float $unitPrice,
    ): Invoice {
        $billing = $this->billingSettings();
        $taxRate = (float) ($billing['tax_rate_percent'] ?? 0);
        $taxInclusive = (bool) ($billing['tax_inclusive'] ?? false);

        return DB::transaction(function () use (
            $invoice,
            $type,
            $description,
            $quantity,
            $unitPrice,
            $taxRate,
            $taxInclusive,
        ): Invoice {
            $lineTotal = round(max(0.01, $quantity) * max(0, $unitPrice), 2);
            $signedAmount = $type->isDeduction() ? -$lineTotal : $lineTotal;

            InvoiceItem::query()->create([
                'invoice_id' => $invoice->id,
                'type' => $type,
                'description' => trim($description),
                'quantity' => max(0.01, $quantity),
                'unit_price' => max(0, $unitPrice),
                'amount' => $signedAmount,
            ]);

            $this->recalculateInvoice($invoice, $taxRate, $taxInclusive);
            $invoice->loadMissing('subscriber');

            if ($invoice->subscriber !== null) {
                $this->syncSubscriberBalance($invoice->subscriber);
            }

            return $invoice->fresh(['items', 'subscriber']) ?? $invoice;
        });
    }

    /**
     * Void an open invoice (reversing any applied wallet credit back to the subscriber).
     */
    public function voidInvoice(Invoice $invoice, ?string $reason = null): Invoice
    {
        return DB::transaction(function () use ($invoice, $reason): Invoice {
            $invoice->loadMissing('subscriber');
            $creditApplied = (float) $invoice->credit_applied_amount;

            $invoice->update([
                'status' => InvoiceStatus::Void,
                'balance_due' => 0,
                'voided_at' => now(),
                'void_reason' => $reason !== null && trim($reason) !== '' ? trim($reason) : null,
            ]);

            if ($invoice->subscriber !== null) {
                if ($creditApplied > 0) {
                    $invoice->subscriber->update([
                        'credit_balance' => round((float) $invoice->subscriber->credit_balance + $creditApplied, 2),
                    ]);
                }

                $this->syncSubscriberBalance($invoice->subscriber);
            }

            return $invoice->fresh() ?? $invoice;
        });
    }

    /**
     * Preview overdue Active Paid subscribers eligible for auto-disconnection,
     * including accounts held by Promise-to-Pay or marked VIP Exempt.
     *
     * @return array{
     *     config: array{
     *         auto_suspend_overdue: bool,
     *         grace_period_days: int,
     *         overdue_suspension_mode: string,
     *         overdue_suspended_profile_name: string,
     *         auto_disconnect_time: string
     *     },
     *     summary: array{ready_count: int, held_count: int, exempt_count: int},
     *     items: list<array<string, mixed>>
     * }
     */
    public function previewOverdueDisconnectionQueue(?Carbon $asOfDate = null, ?int $routerId = null): array
    {
        $asOf = ($asOfDate !== null ? $asOfDate->copy() : Carbon::now())->startOfDay();
        $billing = $this->billingSettings();

        $graceDays = max(0, (int) ($billing['grace_period_days'] ?? 3));
        $autoSuspend = (bool) ($billing['auto_suspend_overdue'] ?? true);
        $suspensionMode = SuspensionMode::tryFrom((string) ($billing['overdue_suspension_mode'] ?? 'switch_profile'))
            ?? SuspensionMode::SwitchProfile;
        $globalProfile = trim((string) ($billing['overdue_suspended_profile_name'] ?? 'PaymentDisconnection'));
        $disconnectTime = (string) ($billing['auto_disconnect_time'] ?? '07:00');
        $graceCutoff = $asOf->copy()->subDays($graceDays);

        $pastGraceInvoices = Invoice::query()
            ->with(['subscriber.router', 'subscriber.internetPlan'])
            ->whereIn('status', [
                InvoiceStatus::Overdue->value,
                InvoiceStatus::Unpaid->value,
                InvoiceStatus::PartiallyPaid->value,
            ])
            ->where('balance_due', '>', 0)
            ->whereDate('due_date', '<=', $graceCutoff->toDateString())
            ->when($routerId !== null, static fn ($q) => $q->where('mikrotik_router_id', $routerId))
            ->orderBy('due_date')
            ->orderBy('id')
            ->get();

        $seenSubscribers = [];
        $items = [];
        $readyCount = 0;
        $heldCount = 0;
        $exemptCount = 0;

        foreach ($pastGraceInvoices as $invoice) {
            $subscriber = $invoice->subscriber;

            if (
                $subscriber === null
                || $subscriber->status !== SubscriberStatus::Active
                || isset($seenSubscribers[$subscriber->id])
            ) {
                continue;
            }

            $seenSubscribers[$subscriber->id] = true;

            $queueStatus = 'ready';

            if ($subscriber->exempt_from_auto_disconnection) {
                $queueStatus = 'vip_exempt';
                $exemptCount++;
            } elseif ($subscriber->isHeldByPromiseToPay($asOf)) {
                $queueStatus = 'held_promise_to_pay';
                $heldCount++;
            } else {
                $readyCount++;
            }

            $targetProfile = $suspensionMode === SuspensionMode::SwitchProfile
                ? $subscriber->effectiveDisconnectionProfile($globalProfile)
                : null;

            $daysPastDue = (int) $invoice->due_date->copy()->startOfDay()->diffInDays($asOf);

            $items[] = [
                'subscriber_id' => $subscriber->id,
                'account_number' => $subscriber->account_number,
                'display_name' => ($subscriber->full_name !== null && trim($subscriber->full_name) !== '')
                    ? $subscriber->full_name
                    : $subscriber->pppoe_username,
                'pppoe_username' => $subscriber->pppoe_username,
                'router_name' => $subscriber->router !== null ? $subscriber->router->name : 'Unassigned',
                'invoice_id' => $invoice->id,
                'invoice_number' => $invoice->invoice_number,
                'due_date' => $invoice->due_date->format('Y-m-d'),
                'days_past_due' => max(0, $daysPastDue),
                'balance_due' => (float) $invoice->balance_due,
                'total_subscriber_balance' => (float) $subscriber->current_balance,
                'has_static_ip' => $subscriber->static_remote_address !== null && trim($subscriber->static_remote_address) !== '',
                'target_mode' => $suspensionMode->value,
                'target_profile' => $targetProfile,
                'queue_status' => $queueStatus,
                'promise_to_pay_until' => $subscriber->promise_to_pay_until?->format('Y-m-d'),
                'promise_to_pay_note' => $subscriber->promise_to_pay_note ?? '',
            ];
        }

        return [
            'config' => [
                'auto_suspend_overdue' => $autoSuspend,
                'grace_period_days' => $graceDays,
                'overdue_suspension_mode' => $suspensionMode->value,
                'overdue_suspended_profile_name' => $globalProfile !== '' ? $globalProfile : 'PaymentDisconnection',
                'auto_disconnect_time' => $disconnectTime,
            ],
            'summary' => [
                'ready_count' => $readyCount,
                'held_count' => $heldCount,
                'exempt_count' => $exemptCount,
            ],
            'items' => $items,
        ];
    }

    /**
     * Mark past-due SOAs as Overdue, apply late fees after grace period, and auto-suspend overdue subscribers on MikroTik.
     *
     * @param  list<int>|null  $excludeSubscriberIds
     * @return array{marked_overdue_count: int, late_fees_applied_count: int, suspended_count: int, skipped_exempt_or_held_count: int}
     */
    public function enforceOverdueAccounts(
        ?Carbon $asOfDate = null,
        ?array $excludeSubscriberIds = null,
        ?User $actor = null,
        string $triggerSource = 'scheduled',
    ): array {
        $asOf = ($asOfDate !== null ? $asOfDate->copy() : Carbon::now())->startOfDay();
        $billing = $this->billingSettings();

        $graceDays = max(0, (int) ($billing['grace_period_days'] ?? 3));
        $autoSuspend = (bool) ($billing['auto_suspend_overdue'] ?? true);
        $suspensionMode = SuspensionMode::tryFrom((string) ($billing['overdue_suspension_mode'] ?? 'switch_profile'))
            ?? SuspensionMode::SwitchProfile;
        $suspendedProfileName = trim((string) ($billing['overdue_suspended_profile_name'] ?? 'PaymentDisconnection'));
        $lateFeeType = (string) ($billing['late_fee_type'] ?? 'none');
        $lateFeeValue = (float) ($billing['late_fee_value'] ?? 0);
        $taxRate = (float) ($billing['tax_rate_percent'] ?? 0);
        $taxInclusive = (bool) ($billing['tax_inclusive'] ?? false);

        $excludedLookup = [];

        if ($excludeSubscriberIds !== null) {
            foreach ($excludeSubscriberIds as $excludedId) {
                $excludedLookup[(int) $excludedId] = true;
            }
        }

        $markedOverdue = Invoice::query()
            ->whereIn('status', [InvoiceStatus::Unpaid->value, InvoiceStatus::PartiallyPaid->value])
            ->where('balance_due', '>', 0)
            ->whereDate('due_date', '<', $asOf->toDateString())
            ->update(['status' => InvoiceStatus::Overdue->value]);

        $graceCutoff = $asOf->copy()->subDays($graceDays);

        $pastGraceInvoices = Invoice::query()
            ->with(['subscriber.router', 'subscriber.internetPlan'])
            ->where('status', InvoiceStatus::Overdue->value)
            ->where('balance_due', '>', 0)
            ->whereDate('due_date', '<=', $graceCutoff->toDateString())
            ->get();

        $lateFeesApplied = 0;
        $suspendedSubscribers = [];
        $skippedExemptOrHeld = [];

        foreach ($pastGraceInvoices as $invoice) {
            if ($lateFeeType !== 'none' && $lateFeeValue > 0 && $invoice->late_fee_applied_at === null) {
                $feeAmount = $lateFeeType === 'percentage'
                    ? round((float) $invoice->balance_due * ($lateFeeValue / 100), 2)
                    : round($lateFeeValue, 2);

                if ($feeAmount > 0) {
                    DB::transaction(function () use ($invoice, $feeAmount, $taxRate, $taxInclusive, $asOf): void {
                        InvoiceItem::query()->create([
                            'invoice_id' => $invoice->id,
                            'type' => InvoiceItemType::LateFee,
                            'description' => 'Overdue Late Payment Fee',
                            'quantity' => 1,
                            'unit_price' => $feeAmount,
                            'amount' => $feeAmount,
                        ]);

                        $invoice->update(['late_fee_applied_at' => now()]);
                        $this->recalculateInvoice($invoice, $taxRate, $taxInclusive, $asOf);

                        if ($invoice->subscriber !== null) {
                            $this->syncSubscriberBalance($invoice->subscriber);
                        }
                    });

                    $lateFeesApplied++;
                }
            }

            $subscriber = $invoice->subscriber;

            if (
                ! $autoSuspend
                || $subscriber === null
                || $subscriber->status !== SubscriberStatus::Active
                || isset($suspendedSubscribers[$subscriber->id])
            ) {
                continue;
            }

            if (
                $subscriber->exempt_from_auto_disconnection
                || $subscriber->isHeldByPromiseToPay($asOf)
                || isset($excludedLookup[$subscriber->id])
            ) {
                $skippedExemptOrHeld[$subscriber->id] = true;

                continue;
            }

            $resolvedProfile = $subscriber->effectiveDisconnectionProfile($suspendedProfileName);
            $effectiveMode = $suspensionMode === SuspensionMode::SwitchProfile && $resolvedProfile !== ''
                ? SuspensionMode::SwitchProfile
                : SuspensionMode::DisableSecret;

            $subscriber->update([
                'status' => SubscriberStatus::Suspended,
                'suspension_mode' => $effectiveMode,
                'suspended_profile_name' => $effectiveMode === SuspensionMode::SwitchProfile ? $resolvedProfile : null,
                'suspended_reason' => sprintf('Overdue %s (Due %s)', $invoice->invoice_number, $invoice->due_date->format('M d, Y')),
                'suspended_at' => now(),
            ]);

            $syncResult = $this->pppoeService->syncSubscriber($subscriber, kickActiveSession: true);

            DisconnectionLog::query()->create([
                'tenant_id' => $subscriber->tenant_id,
                'subscriber_id' => $subscriber->id,
                'mikrotik_router_id' => $subscriber->mikrotik_router_id,
                'invoice_id' => $invoice->id,
                'triggered_by_user_id' => $actor?->id,
                'action' => 'disconnected_overdue',
                'trigger_source' => $triggerSource,
                'suspension_mode' => $effectiveMode->value,
                'profile_applied' => $effectiveMode === SuspensionMode::SwitchProfile ? $resolvedProfile : null,
                'router_synced' => $syncResult['synced'],
                'message' => $syncResult['message'],
            ]);

            $suspendedSubscribers[$subscriber->id] = true;
        }

        return [
            'marked_overdue_count' => $markedOverdue,
            'late_fees_applied_count' => $lateFeesApplied,
            'suspended_count' => count($suspendedSubscribers),
            'skipped_exempt_or_held_count' => count($skippedExemptOrHeld),
        ];
    }

    /**
     * Recalculate invoice subtotal, discounts, tax, penalties, credits, total, and balance due from line items.
     */
    public function recalculateInvoice(
        Invoice $invoice,
        ?float $taxRate = null,
        ?bool $taxInclusive = null,
        ?Carbon $asOf = null,
    ): void {
        if ($taxRate === null || $taxInclusive === null) {
            $billing = $this->billingSettings();
            $taxRate ??= (float) ($billing['tax_rate_percent'] ?? 0);
            $taxInclusive ??= (bool) ($billing['tax_inclusive'] ?? false);
        }

        $items = $invoice->items()->get();

        $subtotal = 0.0;
        $discounts = 0.0;
        $penalties = 0.0;
        $creditApplied = 0.0;

        foreach ($items as $item) {
            $amt = (float) $item->amount;

            if ($item->type === InvoiceItemType::CreditApplied) {
                $creditApplied += abs($amt);
            } elseif ($item->type === InvoiceItemType::LateFee) {
                $penalties += max(0.0, $amt);
            } elseif ($item->type->isDeduction()) {
                $discounts += abs($amt);
            } else {
                $subtotal += max(0.0, $amt);
            }
        }

        $taxableBase = max(0.0, round($subtotal - $discounts, 2));
        $taxAmount = 0.0;

        if ($taxRate > 0 && $taxableBase > 0) {
            $taxAmount = $taxInclusive
                ? round($taxableBase * ($taxRate / (100 + $taxRate)), 2)
                : round($taxableBase * ($taxRate / 100), 2);
        }

        $grossTotal = $taxInclusive
            ? round($taxableBase + $penalties, 2)
            : round($taxableBase + $taxAmount + $penalties, 2);

        $netPayable = max(0.0, round($grossTotal - $creditApplied, 2));
        $amountPaid = (float) $invoice->amount_paid;
        $balanceDue = max(0.0, round($netPayable - $amountPaid, 2));

        $status = $invoice->status;
        $referenceDate = ($asOf !== null ? $asOf->copy() : Carbon::today())->startOfDay();

        if ($status !== InvoiceStatus::Void) {
            if ($balanceDue <= 0.009) {
                $status = InvoiceStatus::Paid;
            } elseif ($invoice->due_date->copy()->startOfDay()->lt($referenceDate)) {
                $status = InvoiceStatus::Overdue;
            } elseif ($amountPaid > 0) {
                $status = InvoiceStatus::PartiallyPaid;
            } else {
                $status = InvoiceStatus::Unpaid;
            }
        }

        $invoice->update([
            'subtotal' => round($subtotal, 2),
            'discount_amount' => round($discounts, 2),
            'tax_amount' => round($taxAmount, 2),
            'penalty_amount' => round($penalties, 2),
            'credit_applied_amount' => round($creditApplied, 2),
            'total_amount' => round($netPayable, 2),
            'balance_due' => $balanceDue,
            'status' => $status,
            'paid_at' => $status === InvoiceStatus::Paid ? ($invoice->paid_at ?? now()) : null,
        ]);
    }

    /**
     * Recompute and persist a subscriber's total unpaid balance across all open statements.
     */
    public function syncSubscriberBalance(Subscriber $subscriber): void
    {
        $openBalance = (float) Invoice::query()
            ->where('subscriber_id', $subscriber->id)
            ->whereIn('status', [
                InvoiceStatus::Unpaid->value,
                InvoiceStatus::PartiallyPaid->value,
                InvoiceStatus::Overdue->value,
            ])
            ->sum('balance_due');

        $subscriber->update([
            'current_balance' => round(max(0.0, $openBalance), 2),
        ]);
    }

    /**
     * Determine whether the subscriber has a billing due date within `[asOf, windowEnd]`.
     */
    private function resolveUpcomingDueDate(Carbon $asOf, Carbon $windowEnd, int $billingDay): ?Carbon
    {
        $candidates = [
            $this->clampedDueDate($asOf->year, $asOf->month, $billingDay),
            $this->clampedDueDate(
                $asOf->copy()->addMonthNoOverflow()->year,
                $asOf->copy()->addMonthNoOverflow()->month,
                $billingDay,
            ),
        ];

        foreach ($candidates as $candidate) {
            if ($candidate->gte($asOf) && $candidate->lte($windowEnd)) {
                return $candidate;
            }
        }

        return null;
    }

    /**
     * Clamp a `billing_day` (1..31) safely to the actual number of days in a given month.
     */
    private function clampedDueDate(int $year, int $month, int $billingDay): Carbon
    {
        $firstOfMonth = Carbon::create($year, $month, 1)->startOfDay();
        $clampedDay = min(max(1, $billingDay), $firstOfMonth->daysInMonth);

        return $firstOfMonth->day($clampedDay);
    }

    /**
     * Retrieve the Billing settings tab values.
     *
     * @return array<string, mixed>
     */
    private function billingSettings(): array
    {
        return $this->settingsManager->all()[SettingsTab::Billing->value] ?? [];
    }
}
