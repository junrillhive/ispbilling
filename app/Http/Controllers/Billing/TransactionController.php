<?php

namespace App\Http\Controllers\Billing;

use App\Enums\InvoiceStatus;
use App\Enums\PaymentMethod;
use App\Enums\SettingsTab;
use App\Enums\SubscriberStatus;
use App\Enums\TransactionStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Billing\StoreTransactionRequest;
use App\Models\Invoice;
use App\Models\Subscriber;
use App\Models\Transaction;
use App\Services\Billing\PaymentService;
use App\Services\SettingsManager;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Inertia\Inertia;
use Inertia\Response;

class TransactionController extends Controller
{
    /**
     * Display the cashier payment transactions ledger with daily & monthly collection KPIs.
     */
    public function index(Request $request, SettingsManager $settingsManager): Response
    {
        $statusFilter = (string) $request->string('status', 'all');
        $methodFilter = (string) $request->string('payment_method', 'all');
        $search = trim((string) $request->string('search', ''));
        $dateFrom = trim((string) $request->string('date_from', ''));
        $dateTo = trim((string) $request->string('date_to', ''));

        $query = Transaction::query()
            ->with(['subscriber', 'invoice', 'collectedBy', 'voidedBy'])
            ->when(
                in_array($statusFilter, ['posted', 'voided'], true),
                static fn (Builder $b) => $b->where('status', $statusFilter),
            )
            ->when(
                in_array($methodFilter, array_map(static fn (PaymentMethod $m): string => $m->value, PaymentMethod::cases()), true),
                static fn (Builder $b) => $b->where('payment_method', $methodFilter),
            )
            ->when($dateFrom !== '', static fn (Builder $b) => $b->whereDate('paid_at', '>=', $dateFrom))
            ->when($dateTo !== '', static fn (Builder $b) => $b->whereDate('paid_at', '<=', $dateTo))
            ->when($search !== '', static function (Builder $b) use ($search): void {
                $like = '%'.$search.'%';
                $b->where(static function (Builder $sub) use ($like): void {
                    $sub->where('receipt_number', 'like', $like)
                        ->orWhere('reference_number', 'like', $like)
                        ->orWhereHas('subscriber', static function (Builder $s) use ($like): void {
                            $s->where('account_number', 'like', $like)
                                ->orWhere('full_name', 'like', $like)
                                ->orWhere('pppoe_username', 'like', $like);
                        });
                });
            })
            ->orderByDesc('paid_at')
            ->orderByDesc('id');

        $paginator = $query->paginate(20)->withQueryString();

        $subscribers = Subscriber::query()
            ->with(['invoices' => static fn ($q) => $q->whereIn('status', [
                InvoiceStatus::Overdue->value,
                InvoiceStatus::PartiallyPaid->value,
                InvoiceStatus::Unpaid->value,
            ])->where('balance_due', '>', 0)->orderBy('due_date')])
            ->where('status', '!=', SubscriberStatus::Ignored->value)
            ->orderBy('full_name')
            ->orderBy('pppoe_username')
            ->get();

        $billingSettings = $settingsManager->all()[SettingsTab::Billing->value] ?? [];

        return Inertia::render('transactions/index', [
            'transactions' => [
                'data' => $paginator->getCollection()->map(static fn (Transaction $t): array => $t->toClientArray())->values()->all(),
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
                'from' => $paginator->firstItem(),
                'to' => $paginator->lastItem(),
            ],
            'kpis' => $this->buildCollectionKpis(),
            'filters' => [
                'status' => $statusFilter,
                'payment_method' => $methodFilter,
                'search' => $search,
                'date_from' => $dateFrom,
                'date_to' => $dateTo,
            ],
            'paymentMethods' => PaymentMethod::options(),
            'subscribers' => $subscribers->map(static fn (Subscriber $s): array => [
                'id' => $s->id,
                'account_number' => $s->account_number,
                'display_name' => ($s->full_name !== null && trim($s->full_name) !== '') ? $s->full_name : $s->pppoe_username,
                'pppoe_username' => $s->pppoe_username,
                'current_balance' => (float) $s->current_balance,
                'credit_balance' => (float) $s->credit_balance,
                'open_invoices' => $s->invoices->map(static fn (Invoice $inv): array => [
                    'id' => $inv->id,
                    'invoice_number' => $inv->invoice_number,
                    'due_date' => $inv->due_date->format('Y-m-d'),
                    'balance_due' => (float) $inv->balance_due,
                    'status' => $inv->status->value,
                ])->values()->all(),
            ])->values()->all(),
            'currencyCode' => (string) ($billingSettings['currency_code'] ?? 'PHP'),
        ]);
    }

    /**
     * Record a cashier or online payment transaction.
     */
    public function store(
        StoreTransactionRequest $request,
        PaymentService $paymentService,
    ): RedirectResponse {
        /** @var array<string, mixed> $validated */
        $validated = $request->validated();

        /** @var Subscriber $subscriber */
        $subscriber = Subscriber::query()->findOrFail((int) $validated['subscriber_id']);

        $invoice = isset($validated['invoice_id']) && $validated['invoice_id'] !== ''
            ? Invoice::query()
                ->where('subscriber_id', $subscriber->id)
                ->findOrFail((int) $validated['invoice_id'])
            : null;

        $result = $paymentService->recordPayment(
            subscriber: $subscriber,
            amount: (float) $validated['amount'],
            paymentMethod: PaymentMethod::from((string) $validated['payment_method']),
            collectedBy: $request->user(),
            invoice: $invoice,
            referenceNumber: isset($validated['reference_number']) ? (string) $validated['reference_number'] : null,
            paidAt: isset($validated['paid_at']) && $validated['paid_at'] !== ''
                ? Carbon::parse((string) $validated['paid_at'])
                : null,
            notes: isset($validated['notes']) ? (string) $validated['notes'] : null,
        );

        $message = sprintf('Payment %s recorded.', $result['transaction']->receipt_number);

        if ($result['auto_reconnected'] && $result['reconnect_message'] !== null) {
            $message .= ' '.$result['reconnect_message'];
        }

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => $message,
        ]);

        return back();
    }

    /**
     * Void a posted transaction and reverse its invoice/wallet effects.
     */
    public function void(
        Request $request,
        Transaction $transaction,
        PaymentService $paymentService,
    ): RedirectResponse {
        $reason = (string) $request->string('void_reason', '');
        $paymentService->voidTransaction($transaction, $request->user(), $reason);

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => sprintf('Receipt %s voided and balances restored.', $transaction->receipt_number),
        ]);

        return back();
    }

    /**
     * Render a clean printable Official Receipt (supporting A4 and 80mm Thermal POS formats).
     */
    public function receipt(Transaction $transaction, SettingsManager $settingsManager): Response
    {
        $transaction->load(['subscriber.internetPlan', 'invoice', 'collectedBy']);
        $billingSettings = $settingsManager->all()[SettingsTab::Billing->value] ?? [];
        $shared = $settingsManager->sharedProps();

        return Inertia::render('transactions/receipt', [
            'transaction' => $transaction->toClientArray(),
            'subscriberBalance' => [
                'current_balance' => $transaction->subscriber !== null
                    ? (float) $transaction->subscriber->current_balance
                    : 0.0,
                'credit_balance' => $transaction->subscriber !== null
                    ? (float) $transaction->subscriber->credit_balance
                    : 0.0,
            ],
            'company' => [
                'name' => $shared['companyName'] !== '' ? $shared['companyName'] : config('app.name'),
                'logoUrl' => $shared['companyLogoUrl'],
            ],
            'currencyCode' => (string) ($billingSettings['currency_code'] ?? 'PHP'),
            'footerNotes' => (string) ($billingSettings['statement_footer_notes'] ?? ''),
        ]);
    }

    /**
     * Compute daily and monthly collection totals by payment method.
     *
     * @return array{
     *     today_total: float,
     *     month_total: float,
     *     month_cash: float,
     *     month_ewallet: float,
     *     month_bank_other: float
     * }
     */
    private function buildCollectionKpis(): array
    {
        $todayTotal = (float) Transaction::query()
            ->where('status', TransactionStatus::Posted->value)
            ->whereDate('paid_at', today()->toDateString())
            ->sum('amount');

        $rawMonth = Transaction::query()
            ->where('status', TransactionStatus::Posted->value)
            ->whereBetween('paid_at', [now()->startOfMonth(), now()->endOfMonth()])
            ->selectRaw("
                COALESCE(SUM(amount), 0) as total_amt,
                COALESCE(SUM(CASE WHEN payment_method = 'cash' THEN amount ELSE 0 END), 0) as cash_amt,
                COALESCE(SUM(CASE WHEN payment_method IN ('gcash', 'maya') THEN amount ELSE 0 END), 0) as ewallet_amt,
                COALESCE(SUM(CASE WHEN payment_method IN ('bank_transfer', 'check', 'gateway') THEN amount ELSE 0 END), 0) as bank_amt
            ")
            ->toBase()
            ->first();

        $vars = $rawMonth !== null ? get_object_vars($rawMonth) : [];

        return [
            'today_total' => round($todayTotal, 2),
            'month_total' => round((float) ($vars['total_amt'] ?? 0), 2),
            'month_cash' => round((float) ($vars['cash_amt'] ?? 0), 2),
            'month_ewallet' => round((float) ($vars['ewallet_amt'] ?? 0), 2),
            'month_bank_other' => round((float) ($vars['bank_amt'] ?? 0), 2),
        ];
    }
}
