<?php

namespace App\Http\Controllers\Billing;

use App\Enums\InvoiceItemType;
use App\Enums\InvoiceStatus;
use App\Enums\PaymentMethod;
use App\Enums\SettingsTab;
use App\Enums\SubscriberStatus;
use App\Enums\TransactionStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Billing\StoreInvoiceItemRequest;
use App\Http\Requests\Billing\StoreManualInvoiceRequest;
use App\Models\DisconnectionLog;
use App\Models\Invoice;
use App\Models\MikrotikRouter;
use App\Models\Subscriber;
use App\Models\Transaction;
use App\Services\Billing\BillingService;
use App\Services\SettingsManager;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Inertia\Inertia;
use Inertia\Response;

class InvoiceController extends Controller
{
    /**
     * Display the filterable Statements of Account (Billing) workspace.
     */
    public function index(Request $request, SettingsManager $settingsManager): Response
    {
        $statusTab = (string) $request->string('status', 'all');
        $search = trim((string) $request->string('search', ''));
        $routerId = $request->integer('router_id') ?: null;
        $month = trim((string) $request->string('month', ''));

        $query = Invoice::query()
            ->with(['subscriber.internetPlan', 'router', 'items'])
            ->when(
                in_array($statusTab, array_map(static fn (InvoiceStatus $s): string => $s->value, InvoiceStatus::cases()), true),
                static fn (Builder $b) => $b->where('status', $statusTab),
            )
            ->when($routerId !== null, static fn (Builder $b) => $b->where('mikrotik_router_id', $routerId))
            ->when(preg_match('/^\d{4}-\d{2}$/', $month) === 1, static function (Builder $b) use ($month): void {
                $monthStart = Carbon::createFromFormat('Y-m-d', $month.'-01');

                if ($monthStart !== null) {
                    $b->whereBetween('due_date', [
                        $monthStart->toDateString(),
                        $monthStart->copy()->endOfMonth()->toDateString(),
                    ]);
                }
            })
            ->when($search !== '', static function (Builder $b) use ($search): void {
                $like = '%'.$search.'%';
                $b->where(static function (Builder $sub) use ($like): void {
                    $sub->where('invoice_number', 'like', $like)
                        ->orWhereHas('subscriber', static function (Builder $s) use ($like): void {
                            $s->where('account_number', 'like', $like)
                                ->orWhere('full_name', 'like', $like)
                                ->orWhere('pppoe_username', 'like', $like)
                                ->orWhere('phone', 'like', $like);
                        });
                });
            })
            ->orderByRaw("CASE WHEN status = 'overdue' THEN 0 WHEN status IN ('unpaid', 'partially_paid') THEN 1 ELSE 2 END")
            ->orderByDesc('due_date')
            ->orderByDesc('id');

        $paginator = $query->paginate(20)->withQueryString();

        $routers = MikrotikRouter::query()->orderBy('name')->get();
        $subscribers = Subscriber::query()
            ->with('internetPlan')
            ->where('status', '!=', SubscriberStatus::Ignored->value)
            ->orderBy('full_name')
            ->orderBy('pppoe_username')
            ->get();

        $billingSettings = $settingsManager->all()[SettingsTab::Billing->value] ?? [];

        return Inertia::render('billing/index', [
            'invoices' => [
                'data' => $paginator->getCollection()->map(static fn (Invoice $inv): array => $inv->toClientArray())->values()->all(),
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
                'from' => $paginator->firstItem(),
                'to' => $paginator->lastItem(),
            ],
            'kpis' => $this->buildKpis(),
            'statusCounts' => $this->buildStatusCounts(),
            'filters' => [
                'status' => $statusTab,
                'search' => $search,
                'router_id' => $routerId,
                'month' => $month,
            ],
            'routers' => $routers->map(static fn (MikrotikRouter $r): array => [
                'id' => $r->id,
                'name' => $r->name,
            ])->values()->all(),
            'subscribers' => $subscribers->map(static fn (Subscriber $s): array => [
                'id' => $s->id,
                'account_number' => $s->account_number,
                'display_name' => ($s->full_name !== null && trim($s->full_name) !== '') ? $s->full_name : $s->pppoe_username,
                'pppoe_username' => $s->pppoe_username,
                'effective_monthly_fee' => $s->effectiveMonthlyFee(),
                'credit_balance' => (float) $s->credit_balance,
                'current_balance' => (float) $s->current_balance,
            ])->values()->all(),
            'paymentMethods' => PaymentMethod::options(),
            'itemTypes' => array_values(array_filter(
                InvoiceItemType::options(),
                static fn (array $opt): bool => $opt['value'] !== InvoiceItemType::CreditApplied->value,
            )),
            'billingConfig' => [
                'currency_code' => (string) ($billingSettings['currency_code'] ?? 'PHP'),
                'invoice_prefix' => (string) ($billingSettings['invoice_prefix'] ?? 'SOA-'),
                'grace_period_days' => (int) ($billingSettings['grace_period_days'] ?? 3),
                'auto_suspend_overdue' => (bool) ($billingSettings['auto_suspend_overdue'] ?? true),
                'overdue_suspension_mode' => (string) ($billingSettings['overdue_suspension_mode'] ?? 'switch_profile'),
                'overdue_suspended_profile_name' => (string) ($billingSettings['overdue_suspended_profile_name'] ?? 'PaymentDisconnection'),
                'auto_disconnect_time' => (string) ($billingSettings['auto_disconnect_time'] ?? '07:00'),
            ],
        ]);
    }

    /**
     * Create a manual or one-off Statement of Account.
     */
    public function store(
        StoreManualInvoiceRequest $request,
        BillingService $billingService,
    ): RedirectResponse {
        /** @var array<string, mixed> $validated */
        $validated = $request->validated();

        /** @var Subscriber $subscriber */
        $subscriber = Subscriber::query()->findOrFail((int) $validated['subscriber_id']);

        /** @var list<array{type: string, description: string, quantity: float|int, unit_price: float|int}> $items */
        $items = $validated['items'];

        $invoice = $billingService->createManualInvoice(
            subscriber: $subscriber,
            items: $items,
            issueDate: (string) $validated['issue_date'],
            dueDate: (string) $validated['due_date'],
            periodStart: isset($validated['billing_period_start']) ? (string) $validated['billing_period_start'] : null,
            periodEnd: isset($validated['billing_period_end']) ? (string) $validated['billing_period_end'] : null,
            notes: isset($validated['notes']) ? (string) $validated['notes'] : null,
            applyAvailableCredit: $request->boolean('apply_available_credit', true),
        );

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => sprintf('Statement %s created.', $invoice->invoice_number),
        ]);

        return back();
    }

    /**
     * Trigger batch Prepaid SOA generation for all eligible Active Paid subscribers.
     */
    public function generate(
        Request $request,
        BillingService $billingService,
    ): RedirectResponse {
        $routerId = $request->integer('router_id') ?: null;
        $result = $billingService->generateDueStatements(routerId: $routerId);

        Inertia::flash('toast', [
            'type' => $result['generated_count'] > 0 ? 'success' : 'info',
            'message' => $result['generated_count'] > 0
                ? sprintf(
                    'Generated %d Prepaid SOA(s) (%d auto-settled by advance credit).',
                    $result['generated_count'],
                    $result['auto_paid_by_credit_count'],
                )
                : 'No new statements due for generation within the current billing window.',
        ]);

        return back();
    }

    /**
     * Preview the overdue Auto-Disconnection Queue and recent cut-off execution logs.
     */
    public function disconnectionQueue(
        Request $request,
        BillingService $billingService,
    ): JsonResponse {
        $routerId = $request->integer('router_id') ?: null;
        $preview = $billingService->previewOverdueDisconnectionQueue(routerId: $routerId);

        $logs = DisconnectionLog::query()
            ->with(['subscriber', 'router', 'invoice', 'triggeredBy'])
            ->when($routerId !== null, static fn (Builder $q) => $q->where('mikrotik_router_id', $routerId))
            ->latest('id')
            ->limit(40)
            ->get()
            ->map(static fn (DisconnectionLog $log): array => $log->toClientArray())
            ->values()
            ->all();

        return response()->json([
            ...$preview,
            'logs' => $logs,
        ]);
    }

    /**
     * Trigger overdue detection, late fee application, and MikroTik auto-disconnection.
     */
    public function enforceOverdue(
        Request $request,
        BillingService $billingService,
    ): RedirectResponse {
        /** @var array{exclude_subscriber_ids?: list<int|string>} $validated */
        $validated = $request->validate([
            'exclude_subscriber_ids' => ['nullable', 'array'],
            'exclude_subscriber_ids.*' => ['integer'],
        ]);

        $excludeIds = isset($validated['exclude_subscriber_ids'])
            ? array_map('intval', $validated['exclude_subscriber_ids'])
            : null;

        $result = $billingService->enforceOverdueAccounts(
            excludeSubscriberIds: $excludeIds,
            actor: $request->user(),
            triggerSource: 'manual',
        );

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => sprintf(
                'Overdue check complete: %d marked overdue, %d late fee(s) applied, %d disconnected, %d skipped (exempt/held).',
                $result['marked_overdue_count'],
                $result['late_fees_applied_count'],
                $result['suspended_count'],
                $result['skipped_exempt_or_held_count'],
            ),
        ]);

        return back();
    }

    /**
     * Append a rebate, discount, or extra charge line item to an open SOA.
     */
    public function storeItem(
        StoreInvoiceItemRequest $request,
        Invoice $invoice,
        BillingService $billingService,
    ): RedirectResponse {
        if (! $invoice->status->isOpen()) {
            Inertia::flash('toast', [
                'type' => 'error',
                'message' => 'Only open statements can be adjusted.',
            ]);

            return back();
        }

        /** @var array<string, mixed> $validated */
        $validated = $request->validated();

        $billingService->addLineItem(
            invoice: $invoice,
            type: InvoiceItemType::from((string) $validated['type']),
            description: (string) $validated['description'],
            quantity: (float) $validated['quantity'],
            unitPrice: (float) $validated['unit_price'],
        );

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => sprintf('Line item added to %s.', $invoice->invoice_number),
        ]);

        return back();
    }

    /**
     * Void an unpaid statement of account.
     */
    public function void(
        Request $request,
        Invoice $invoice,
        BillingService $billingService,
    ): RedirectResponse {
        if ((float) $invoice->amount_paid > 0) {
            Inertia::flash('toast', [
                'type' => 'error',
                'message' => 'Void posted payment transactions first before voiding this statement.',
            ]);

            return back();
        }

        $reason = (string) $request->string('void_reason', '');
        $billingService->voidInvoice($invoice, $reason);

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => sprintf('Statement %s voided.', $invoice->invoice_number),
        ]);

        return back();
    }

    /**
     * Render a clean printable A4 Statement of Account view.
     */
    public function print(Invoice $invoice, SettingsManager $settingsManager): Response
    {
        $invoice->load(['subscriber.internetPlan', 'router', 'items']);

        $previousBalance = (float) Invoice::query()
            ->where('subscriber_id', $invoice->subscriber_id)
            ->whereKeyNot($invoice->id)
            ->whereIn('status', [
                InvoiceStatus::Unpaid->value,
                InvoiceStatus::PartiallyPaid->value,
                InvoiceStatus::Overdue->value,
            ])
            ->whereDate('due_date', '<=', $invoice->due_date->toDateString())
            ->sum('balance_due');

        $allSettings = $settingsManager->all();
        $billingSettings = $allSettings[SettingsTab::Billing->value] ?? [];
        $shared = $settingsManager->sharedProps();

        return Inertia::render('billing/print', [
            'invoice' => $invoice->toClientArray(),
            'previousBalance' => round($previousBalance, 2),
            'company' => [
                'name' => $shared['companyName'] !== '' ? $shared['companyName'] : config('app.name'),
                'logoUrl' => $shared['companyLogoUrl'],
            ],
            'currencyCode' => (string) ($billingSettings['currency_code'] ?? 'PHP'),
            'footerNotes' => (string) ($billingSettings['statement_footer_notes'] ?? ''),
        ]);
    }

    /**
     * Compute aggregate billing KPI cards.
     *
     * @return array{
     *     billed_this_month: float,
     *     open_receivables: float,
     *     overdue_amount: float,
     *     overdue_count: int,
     *     collected_this_month: float
     * }
     */
    private function buildKpis(): array
    {
        $monthStart = now()->startOfMonth()->toDateString();
        $monthEnd = now()->endOfMonth()->toDateString();

        $billedThisMonth = (float) Invoice::query()
            ->where('status', '!=', InvoiceStatus::Void->value)
            ->whereBetween('issue_date', [$monthStart, $monthEnd])
            ->sum('total_amount');

        $openReceivables = (float) Invoice::query()
            ->whereIn('status', [
                InvoiceStatus::Unpaid->value,
                InvoiceStatus::PartiallyPaid->value,
                InvoiceStatus::Overdue->value,
            ])
            ->sum('balance_due');

        $rawOverdue = Invoice::query()
            ->where('status', InvoiceStatus::Overdue->value)
            ->selectRaw('COUNT(*) as cnt, COALESCE(SUM(balance_due), 0) as amt')
            ->toBase()
            ->first();
        $overdueVars = $rawOverdue !== null ? get_object_vars($rawOverdue) : [];

        $collectedThisMonth = (float) Transaction::query()
            ->where('status', TransactionStatus::Posted->value)
            ->whereBetween('paid_at', [now()->startOfMonth(), now()->endOfMonth()])
            ->sum('amount');

        return [
            'billed_this_month' => round($billedThisMonth, 2),
            'open_receivables' => round($openReceivables, 2),
            'overdue_amount' => round((float) ($overdueVars['amt'] ?? 0), 2),
            'overdue_count' => (int) ($overdueVars['cnt'] ?? 0),
            'collected_this_month' => round($collectedThisMonth, 2),
        ];
    }

    /**
     * Compute status tab counts.
     *
     * @return array<string, int>
     */
    private function buildStatusCounts(): array
    {
        $raw = Invoice::query()
            ->selectRaw("
                COUNT(*) as all_count,
                COALESCE(SUM(CASE WHEN status = 'unpaid' THEN 1 ELSE 0 END), 0) as unpaid_count,
                COALESCE(SUM(CASE WHEN status = 'partially_paid' THEN 1 ELSE 0 END), 0) as partially_paid_count,
                COALESCE(SUM(CASE WHEN status = 'overdue' THEN 1 ELSE 0 END), 0) as overdue_count,
                COALESCE(SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END), 0) as paid_count,
                COALESCE(SUM(CASE WHEN status = 'void' THEN 1 ELSE 0 END), 0) as void_count
            ")
            ->toBase()
            ->first();

        $vars = $raw !== null ? get_object_vars($raw) : [];

        return [
            'all' => (int) ($vars['all_count'] ?? 0),
            'unpaid' => (int) ($vars['unpaid_count'] ?? 0),
            'partially_paid' => (int) ($vars['partially_paid_count'] ?? 0),
            'overdue' => (int) ($vars['overdue_count'] ?? 0),
            'paid' => (int) ($vars['paid_count'] ?? 0),
            'void' => (int) ($vars['void_count'] ?? 0),
        ];
    }
}
