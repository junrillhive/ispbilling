<?php

namespace App\Http\Controllers\Subscribers;

use App\Enums\InvoiceItemType;
use App\Enums\PaymentMethod;
use App\Enums\SettingsTab;
use App\Enums\SubscriberBillingType;
use App\Enums\SubscriberStatus;
use App\Enums\SubscriberSyncStatus;
use App\Enums\SuspensionMode;
use App\Http\Controllers\Controller;
use App\Http\Requests\Subscribers\SaveSubscriberRequest;
use App\Http\Requests\Subscribers\SuspendSubscriberRequest;
use App\Models\DisconnectionLog;
use App\Models\InternetPlan;
use App\Models\MikrotikRouter;
use App\Models\Subscriber;
use App\Services\SettingsManager;
use App\Services\Subscribers\MikrotikPppoeService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class SubscriberController extends Controller
{
    /**
     * Display the filterable subscriber directory with deferred live PPPoE session telemetry.
     */
    public function index(
        Request $request,
        MikrotikPppoeService $pppoeService,
        SettingsManager $settingsManager,
    ): Response {
        $activeTab = (string) $request->string('tab', 'all');
        $search = trim((string) $request->string('search', ''));
        $routerId = $request->integer('router_id') ?: null;
        $planId = $request->integer('plan_id') ?: null;

        $query = Subscriber::query()
            ->with(['router', 'internetPlan'])
            ->when($activeTab !== 'ignored' && $activeTab !== 'all_with_ignored', static function (Builder $builder) use ($activeTab): void {
                if ($activeTab === 'all') {
                    $builder->where('status', '!=', SubscriberStatus::Ignored->value);
                }
            })
            ->when($activeTab === 'active', static fn (Builder $b) => $b->where('status', SubscriberStatus::Active->value))
            ->when($activeTab === 'waiting_list', static fn (Builder $b) => $b->where('status', SubscriberStatus::PendingOnboarding->value))
            ->when($activeTab === 'suspended', static fn (Builder $b) => $b->where('status', SubscriberStatus::Suspended->value))
            ->when($activeTab === 'complimentary', static fn (Builder $b) => $b
                ->where('billing_type', SubscriberBillingType::Complimentary->value)
                ->where('status', '!=', SubscriberStatus::Ignored->value))
            ->when($activeTab === 'disconnected', static fn (Builder $b) => $b->where('status', SubscriberStatus::Disconnected->value))
            ->when($activeTab === 'ignored', static fn (Builder $b) => $b->where('status', SubscriberStatus::Ignored->value))
            ->when($routerId !== null, static fn (Builder $b) => $b->where('mikrotik_router_id', $routerId))
            ->when($planId !== null, static fn (Builder $b) => $b->where('internet_plan_id', $planId))
            ->when($search !== '', static function (Builder $builder) use ($search): void {
                $like = '%'.$search.'%';
                $builder->where(static function (Builder $sub) use ($like): void {
                    $sub->where('account_number', 'like', $like)
                        ->orWhere('full_name', 'like', $like)
                        ->orWhere('pppoe_username', 'like', $like)
                        ->orWhere('phone', 'like', $like)
                        ->orWhere('barangay', 'like', $like)
                        ->orWhere('city_municipality', 'like', $like)
                        ->orWhere('onu_serial', 'like', $like)
                        ->orWhere('mac_address', 'like', $like);
                });
            })
            ->orderByRaw("CASE WHEN status = 'pending_onboarding' THEN 0 ELSE 1 END")
            ->orderByDesc('id');

        $paginator = $query->paginate(20)->withQueryString();

        $routers = MikrotikRouter::query()
            ->orderByDesc('is_default')
            ->orderBy('name')
            ->get();

        $plans = InternetPlan::query()
            ->where('is_active', true)
            ->orderBy('monthly_price')
            ->orderBy('name')
            ->get();

        $allSettings = $settingsManager->all();
        $subscriberSettings = $allSettings[SettingsTab::Subscribers->value];
        $billingSettings = $allSettings[SettingsTab::Billing->value];

        return Inertia::render('subscribers/index', [
            'subscribers' => [
                'data' => $paginator->getCollection()->map(static fn (Subscriber $sub): array => $sub->toClientArray())->values()->all(),
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
                'from' => $paginator->firstItem(),
                'to' => $paginator->lastItem(),
            ],
            'counts' => $this->buildStatusCounts(),
            'filters' => [
                'tab' => $activeTab,
                'search' => $search,
                'router_id' => $routerId,
                'plan_id' => $planId,
            ],
            'routers' => $routers->map(static fn (MikrotikRouter $r): array => $r->toClientArray())->values()->all(),
            'plans' => $plans->map(static fn (InternetPlan $p): array => $p->toClientArray())->values()->all(),
            'subscriberConfig' => [
                'currency_code' => (string) ($billingSettings['currency_code'] ?? 'PHP'),
                'require_phone_number' => (bool) ($subscriberSettings['require_phone_number'] ?? true),
                'require_gps_coordinates' => (bool) ($subscriberSettings['require_gps_coordinates'] ?? false),
                'account_number_prefix' => (string) ($subscriberSettings['account_number_prefix'] ?? 'SUB-'),
                'default_suspension_mode' => (string) ($billingSettings['overdue_suspension_mode'] ?? 'switch_profile'),
                'default_disconnection_profile' => (string) ($billingSettings['overdue_suspended_profile_name'] ?? 'PaymentDisconnection'),
            ],
            'liveSessions' => Inertia::defer(fn (): array => $pppoeService->fetchActiveSessionsMap($routers)),
        ]);
    }

    /**
     * Store a newly created subscriber and push its PPPoE secret to MikroTik.
     */
    public function store(
        SaveSubscriberRequest $request,
        MikrotikPppoeService $pppoeService,
        SettingsManager $settingsManager,
    ): RedirectResponse {
        $subscriberSettings = $settingsManager->all()[SettingsTab::Subscribers->value];
        $prefix = (string) ($subscriberSettings['account_number_prefix'] ?? 'SUB-');
        $padding = (int) ($subscriberSettings['account_number_padding'] ?? 5);

        $attributes = $request->subscriberAttributes();
        $attributes['account_number'] = Subscriber::nextAccountNumber($prefix, $padding);
        $attributes['sync_status'] = SubscriberSyncStatus::Pending->value;

        if ($attributes['status'] === SubscriberStatus::Active->value) {
            $attributes['onboarded_at'] = now();
        }

        /** @var Subscriber $subscriber */
        $subscriber = Subscriber::query()->create($attributes);

        $syncResult = $pppoeService->syncSubscriber($subscriber);

        Inertia::flash('toast', [
            'type' => $syncResult['synced'] ? 'success' : 'warning',
            'message' => $syncResult['synced']
                ? sprintf('Subscriber %s created and synced to MikroTik.', $subscriber->account_number)
                : $syncResult['message'],
        ]);

        return back();
    }

    /**
     * Display the dedicated subscriber detail profile page with deferred live session telemetry.
     */
    public function show(
        Subscriber $subscriber,
        MikrotikPppoeService $pppoeService,
        SettingsManager $settingsManager,
    ): Response {
        $subscriber->load([
            'router',
            'internetPlan',
            'invoices.items',
            'transactions.invoice',
            'transactions.collectedBy',
            'transactions.voidedBy',
        ]);

        $routers = MikrotikRouter::query()
            ->orderByDesc('is_default')
            ->orderBy('name')
            ->get();

        $plans = InternetPlan::query()
            ->where('is_active', true)
            ->orderBy('monthly_price')
            ->orderBy('name')
            ->get();

        $allSettings = $settingsManager->all();
        $subscriberSettings = $allSettings[SettingsTab::Subscribers->value];
        $billingSettings = $allSettings[SettingsTab::Billing->value];

        return Inertia::render('subscribers/show', [
            'subscriber' => $subscriber->toClientArray(),
            'invoices' => $subscriber->invoices->take(24)->map(static fn ($inv): array => $inv->toClientArray())->values()->all(),
            'transactions' => $subscriber->transactions->take(24)->map(static fn ($txn): array => $txn->toClientArray())->values()->all(),
            'paymentMethods' => PaymentMethod::options(),
            'itemTypes' => array_values(array_filter(
                InvoiceItemType::options(),
                static fn (array $opt): bool => $opt['value'] !== InvoiceItemType::CreditApplied->value,
            )),
            'routers' => $routers->map(static fn (MikrotikRouter $r): array => $r->toClientArray())->values()->all(),
            'plans' => $plans->map(static fn (InternetPlan $p): array => $p->toClientArray())->values()->all(),
            'subscriberConfig' => [
                'currency_code' => (string) ($billingSettings['currency_code'] ?? 'PHP'),
                'require_phone_number' => (bool) ($subscriberSettings['require_phone_number'] ?? true),
                'require_gps_coordinates' => (bool) ($subscriberSettings['require_gps_coordinates'] ?? false),
                'account_number_prefix' => (string) ($subscriberSettings['account_number_prefix'] ?? 'SUB-'),
                'default_suspension_mode' => (string) ($billingSettings['overdue_suspension_mode'] ?? 'switch_profile'),
                'default_disconnection_profile' => $subscriber->effectiveDisconnectionProfile(
                    (string) ($billingSettings['overdue_suspended_profile_name'] ?? 'PaymentDisconnection'),
                ),
            ],
            'liveSession' => Inertia::defer(fn (): array => $pppoeService->fetchSingleSubscriberSession($subscriber)),
        ]);
    }

    /**
     * Update or onboard a subscriber and synchronize changes to MikroTik.
     */
    public function update(
        SaveSubscriberRequest $request,
        Subscriber $subscriber,
        MikrotikPppoeService $pppoeService,
    ): RedirectResponse {
        $previousUsername = $subscriber->pppoe_username;
        $previousPlanId = $subscriber->internet_plan_id;
        $wasPendingOnboarding = $subscriber->status === SubscriberStatus::PendingOnboarding;

        $attributes = $request->subscriberAttributes();

        if ($wasPendingOnboarding && $attributes['status'] === SubscriberStatus::Active->value && $subscriber->onboarded_at === null) {
            $attributes['onboarded_at'] = now();
        }

        $subscriber->update($attributes);
        $subscriber->refresh();

        $shouldKick = $previousUsername !== $subscriber->pppoe_username
            || $previousPlanId !== $subscriber->internet_plan_id;

        $syncResult = $pppoeService->syncSubscriber(
            subscriber: $subscriber,
            previousUsername: $previousUsername,
            kickActiveSession: $shouldKick,
        );

        $actionLabel = $wasPendingOnboarding && $subscriber->status === SubscriberStatus::Active
            ? sprintf('Subscriber %s onboarded and activated.', $subscriber->account_number)
            : sprintf('Subscriber %s updated.', $subscriber->account_number);

        Inertia::flash('toast', [
            'type' => $syncResult['synced'] ? 'success' : 'warning',
            'message' => $syncResult['synced'] ? $actionLabel : $syncResult['message'],
        ]);

        return back();
    }

    /**
     * Soft-delete a subscriber locally, removing the `/ppp/secret` on MikroTik only when explicitly opted in.
     */
    public function destroy(
        Request $request,
        Subscriber $subscriber,
        MikrotikPppoeService $pppoeService,
    ): RedirectResponse {
        $deleteFromRouter = $request->boolean('delete_from_router', false);
        $accountNumber = $subscriber->account_number;
        $toastType = 'success';
        $toastMessage = sprintf('Subscriber %s archived (PPPoE secret kept on router).', $accountNumber);

        if ($deleteFromRouter) {
            $removeResult = $pppoeService->removeSecretFromRouter($subscriber);
            $toastType = $removeResult['removed'] ? 'success' : 'warning';
            $toastMessage = $removeResult['removed']
                ? sprintf('Subscriber %s archived and PPPoE secret removed from router.', $accountNumber)
                : $removeResult['message'];
        }

        $subscriber->delete();

        Inertia::flash('toast', [
            'type' => $toastType,
            'message' => $toastMessage,
        ]);

        return to_route('subscribers.index');
    }

    /**
     * Suspend a subscriber via either PPP profile switch or secret disable, kicking any active session immediately.
     */
    public function suspend(
        SuspendSubscriberRequest $request,
        Subscriber $subscriber,
        MikrotikPppoeService $pppoeService,
    ): RedirectResponse {
        /** @var array<string, mixed> $validated */
        $validated = $request->validated();
        $mode = SuspensionMode::from((string) $validated['suspension_mode']);

        $subscriber->update([
            'status' => SubscriberStatus::Suspended,
            'suspension_mode' => $mode,
            'suspended_profile_name' => $mode === SuspensionMode::SwitchProfile
                ? trim((string) ($validated['suspended_profile_name'] ?? ''))
                : null,
            'suspended_reason' => isset($validated['suspended_reason']) && trim((string) $validated['suspended_reason']) !== ''
                ? trim((string) $validated['suspended_reason'])
                : null,
            'suspended_at' => now(),
        ]);

        $syncResult = $pppoeService->syncSubscriber(
            subscriber: $subscriber,
            kickActiveSession: true,
        );

        DisconnectionLog::query()->create([
            'tenant_id' => $subscriber->tenant_id,
            'subscriber_id' => $subscriber->id,
            'mikrotik_router_id' => $subscriber->mikrotik_router_id,
            'triggered_by_user_id' => $request->user()?->id,
            'action' => 'manual_suspend',
            'trigger_source' => 'manual',
            'suspension_mode' => $mode->value,
            'profile_applied' => $subscriber->suspended_profile_name,
            'router_synced' => $syncResult['synced'],
            'message' => $syncResult['message'],
        ]);

        Inertia::flash('toast', [
            'type' => $syncResult['synced'] ? 'success' : 'warning',
            'message' => $syncResult['synced']
                ? sprintf('Subscriber %s suspended and active PPPoE session kicked.', $subscriber->account_number)
                : $syncResult['message'],
        ]);

        return back();
    }

    /**
     * Update a subscriber's VIP auto-disconnection exemption and Promise-to-Pay hold date.
     */
    public function updateDisconnectionControls(
        Request $request,
        Subscriber $subscriber,
    ): RedirectResponse {
        /** @var array{exempt_from_auto_disconnection: bool, promise_to_pay_until?: string|null, promise_to_pay_note?: string|null} $validated */
        $validated = $request->validate([
            'exempt_from_auto_disconnection' => ['required', 'boolean'],
            'promise_to_pay_until' => ['nullable', 'date'],
            'promise_to_pay_note' => ['nullable', 'string', 'max:255'],
        ]);

        $promiseDate = isset($validated['promise_to_pay_until']) && trim((string) $validated['promise_to_pay_until']) !== ''
            ? trim((string) $validated['promise_to_pay_until'])
            : null;

        $promiseNote = $promiseDate !== null && isset($validated['promise_to_pay_note']) && trim((string) $validated['promise_to_pay_note']) !== ''
            ? trim((string) $validated['promise_to_pay_note'])
            : null;

        $subscriber->update([
            'exempt_from_auto_disconnection' => (bool) $validated['exempt_from_auto_disconnection'],
            'promise_to_pay_until' => $promiseDate,
            'promise_to_pay_note' => $promiseNote,
        ]);

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => sprintf('Auto-disconnection controls updated for %s.', $subscriber->account_number),
        ]);

        return back();
    }

    /**
     * Reconnect a suspended or disconnected subscriber back to Active status and restore their plan profile.
     */
    public function reconnect(
        Request $request,
        Subscriber $subscriber,
        MikrotikPppoeService $pppoeService,
    ): RedirectResponse {
        $subscriber->update([
            'status' => SubscriberStatus::Active,
            'suspension_mode' => null,
            'suspended_reason' => null,
            'suspended_at' => null,
            'disconnected_at' => null,
        ]);

        $syncResult = $pppoeService->syncSubscriber(
            subscriber: $subscriber,
            kickActiveSession: true,
        );

        $subscriber->loadMissing('internetPlan');

        DisconnectionLog::query()->create([
            'tenant_id' => $subscriber->tenant_id,
            'subscriber_id' => $subscriber->id,
            'mikrotik_router_id' => $subscriber->mikrotik_router_id,
            'triggered_by_user_id' => $request->user()?->id,
            'action' => 'manual_reconnect',
            'trigger_source' => 'manual',
            'suspension_mode' => null,
            'profile_applied' => $subscriber->internetPlan?->mikrotik_profile_name,
            'router_synced' => $syncResult['synced'],
            'message' => $syncResult['message'],
        ]);

        Inertia::flash('toast', [
            'type' => $syncResult['synced'] ? 'success' : 'warning',
            'message' => $syncResult['synced']
                ? sprintf('Subscriber %s reconnected on MikroTik.', $subscriber->account_number)
                : $syncResult['message'],
        ]);

        return back();
    }

    /**
     * Permanently disconnect a subscriber while keeping their historical record, disabling `/ppp/secret` and kicking active sessions.
     */
    public function disconnect(
        Subscriber $subscriber,
        MikrotikPppoeService $pppoeService,
    ): RedirectResponse {
        $subscriber->update([
            'status' => SubscriberStatus::Disconnected,
            'disconnected_at' => now(),
        ]);

        $syncResult = $pppoeService->syncSubscriber(
            subscriber: $subscriber,
            kickActiveSession: true,
        );

        Inertia::flash('toast', [
            'type' => $syncResult['synced'] ? 'success' : 'warning',
            'message' => $syncResult['synced']
                ? sprintf('Subscriber %s disconnected and PPPoE secret disabled.', $subscriber->account_number)
                : $syncResult['message'],
        ]);

        return back();
    }

    /**
     * Retry pushing a subscriber's PPPoE secret state to MikroTik.
     */
    public function sync(
        Subscriber $subscriber,
        MikrotikPppoeService $pppoeService,
    ): RedirectResponse {
        $syncResult = $pppoeService->syncSubscriber($subscriber);

        Inertia::flash('toast', [
            'type' => $syncResult['synced'] ? 'success' : 'error',
            'message' => $syncResult['message'],
        ]);

        return back();
    }

    /**
     * Kick a subscriber's currently active `/ppp/active` session on MikroTik.
     */
    public function kickSession(
        Subscriber $subscriber,
        MikrotikPppoeService $pppoeService,
    ): RedirectResponse {
        $result = $pppoeService->kickSession($subscriber);

        Inertia::flash('toast', [
            'type' => $result['kicked'] ? 'success' : 'error',
            'message' => $result['message'],
        ]);

        return back();
    }

    /**
     * Quick-create an Internet Plan directly from the Subscriber onboarding/creation sheet.
     */
    public function storePlan(Request $request): RedirectResponse
    {
        /** @var array<string, mixed> $validated */
        $validated = $request->validate([
            'mikrotik_router_id' => ['nullable', 'integer', 'exists:mikrotik_routers,id'],
            'name' => ['required', 'string', 'max:120'],
            'mikrotik_profile_name' => ['required', 'string', 'max:120'],
            'monthly_price' => ['required', 'numeric', 'min:0', 'max:1000000'],
            'download_mbps' => ['nullable', 'integer', 'min:1', 'max:100000'],
            'upload_mbps' => ['nullable', 'integer', 'min:1', 'max:100000'],
        ]);

        $plan = InternetPlan::query()->create([
            'mikrotik_router_id' => isset($validated['mikrotik_router_id']) && $validated['mikrotik_router_id'] !== ''
                ? (int) $validated['mikrotik_router_id']
                : null,
            'name' => trim((string) $validated['name']),
            'code' => strtoupper(preg_replace('/[^A-Za-z0-9]+/', '-', (string) $validated['mikrotik_profile_name']) ?? ''),
            'mikrotik_profile_name' => trim((string) $validated['mikrotik_profile_name']),
            'monthly_price' => (float) $validated['monthly_price'],
            'download_mbps' => isset($validated['download_mbps']) ? (int) $validated['download_mbps'] : null,
            'upload_mbps' => isset($validated['upload_mbps']) ? (int) $validated['upload_mbps'] : null,
            'is_active' => true,
        ]);

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => sprintf('Internet plan "%s" created.', $plan->name),
        ]);

        return back();
    }

    /**
     * Compute aggregate KPI badge counts across subscriber statuses.
     *
     * @return array{
     *     total: int,
     *     active: int,
     *     waiting_list: int,
     *     suspended: int,
     *     complimentary: int,
     *     disconnected: int,
     *     ignored: int,
     *     sync_failed: int
     * }
     */
    private function buildStatusCounts(): array
    {
        $rawRow = Subscriber::query()
            ->selectRaw("
                COALESCE(SUM(CASE WHEN status != 'ignored' THEN 1 ELSE 0 END), 0) as total_count,
                COALESCE(SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END), 0) as active_count,
                COALESCE(SUM(CASE WHEN status = 'pending_onboarding' THEN 1 ELSE 0 END), 0) as waiting_list_count,
                COALESCE(SUM(CASE WHEN status = 'suspended' THEN 1 ELSE 0 END), 0) as suspended_count,
                COALESCE(SUM(CASE WHEN billing_type = 'complimentary' AND status != 'ignored' THEN 1 ELSE 0 END), 0) as complimentary_count,
                COALESCE(SUM(CASE WHEN status = 'disconnected' THEN 1 ELSE 0 END), 0) as disconnected_count,
                COALESCE(SUM(CASE WHEN status = 'ignored' THEN 1 ELSE 0 END), 0) as ignored_count,
                COALESCE(SUM(CASE WHEN sync_status = 'failed' AND status != 'ignored' THEN 1 ELSE 0 END), 0) as sync_failed_count
            ")
            ->toBase()
            ->first();

        $counts = $rawRow !== null ? get_object_vars($rawRow) : [];

        return [
            'total' => (int) ($counts['total_count'] ?? 0),
            'active' => (int) ($counts['active_count'] ?? 0),
            'waiting_list' => (int) ($counts['waiting_list_count'] ?? 0),
            'suspended' => (int) ($counts['suspended_count'] ?? 0),
            'complimentary' => (int) ($counts['complimentary_count'] ?? 0),
            'disconnected' => (int) ($counts['disconnected_count'] ?? 0),
            'ignored' => (int) ($counts['ignored_count'] ?? 0),
            'sync_failed' => (int) ($counts['sync_failed_count'] ?? 0),
        ];
    }
}
