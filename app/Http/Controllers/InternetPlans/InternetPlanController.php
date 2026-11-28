<?php

namespace App\Http\Controllers\InternetPlans;

use App\Enums\InternetPlanCategory;
use App\Enums\SettingsTab;
use App\Enums\SubscriberBillingType;
use App\Enums\SubscriberStatus;
use App\Enums\SubscriberSyncStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\InternetPlans\DeleteInternetPlanRequest;
use App\Http\Requests\InternetPlans\SaveInternetPlanRequest;
use App\Models\InternetPlan;
use App\Models\MikrotikRouter;
use App\Models\Subscriber;
use App\Services\InternetPlans\MikrotikPlanSyncService;
use App\Services\SettingsManager;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class InternetPlanController extends Controller
{
    /**
     * Display the Internet Plans catalog with KPI summary, category/router filters, and subscriber counts.
     */
    public function index(Request $request, SettingsManager $settingsManager): Response
    {
        $categoryFilter = (string) $request->string('category', 'all');
        $routerFilter = (string) $request->string('router_id', 'all');
        $search = trim((string) $request->string('search', ''));

        $plansQuery = InternetPlan::query()
            ->with('router')
            ->withCount([
                'subscribers',
                'subscribers as active_subscribers_count' => static fn (Builder $b) => $b->where('status', SubscriberStatus::Active->value),
            ])
            ->when($categoryFilter === 'inactive', static fn (Builder $b) => $b->where('is_active', false))
            ->when(
                in_array($categoryFilter, array_map(static fn (InternetPlanCategory $c): string => $c->value, InternetPlanCategory::cases()), true),
                static fn (Builder $b) => $b->where('category', $categoryFilter)->where('is_active', true),
            )
            ->when($routerFilter === 'global', static fn (Builder $b) => $b->whereNull('mikrotik_router_id'))
            ->when(ctype_digit($routerFilter), static fn (Builder $b) => $b->where('mikrotik_router_id', (int) $routerFilter))
            ->when($search !== '', static function (Builder $builder) use ($search): void {
                $like = '%'.$search.'%';
                $builder->where(static function (Builder $sub) use ($like): void {
                    $sub->where('name', 'like', $like)
                        ->orWhere('code', 'like', $like)
                        ->orWhere('mikrotik_profile_name', 'like', $like)
                        ->orWhere('rate_limit', 'like', $like);
                });
            })
            ->orderByDesc('is_active')
            ->orderBy('monthly_price')
            ->orderBy('name');

        $plans = $plansQuery->get();

        $routers = MikrotikRouter::query()
            ->orderByDesc('is_default')
            ->orderBy('name')
            ->get();

        $allSettings = $settingsManager->all();
        $billingSettings = $allSettings[SettingsTab::Billing->value];
        $planSettings = $allSettings[SettingsTab::InternetPlans->value];

        return Inertia::render('internet-plans/index', [
            'plans' => $plans->map(static fn (InternetPlan $plan): array => $plan->toClientArray())->values()->all(),
            'kpis' => $this->buildKpis(),
            'categoryCounts' => $this->buildCategoryCounts(),
            'categories' => InternetPlanCategory::options(),
            'filters' => [
                'category' => $categoryFilter,
                'router_id' => $routerFilter,
                'search' => $search,
            ],
            'routers' => $routers->map(static fn (MikrotikRouter $r): array => $r->toClientArray())->values()->all(),
            'planConfig' => [
                'currency_code' => (string) ($billingSettings['currency_code'] ?? 'PHP'),
                'default_billing_cycle' => (string) ($planSettings['default_billing_cycle'] ?? 'monthly'),
                'speed_unit' => (string) ($planSettings['speed_unit'] ?? 'mbps'),
            ],
        ]);
    }

    /**
     * Store a newly created Internet Plan and sync its `/ppp/profile` to target MikroTik router(s).
     */
    public function store(
        SaveInternetPlanRequest $request,
        MikrotikPlanSyncService $syncService,
    ): RedirectResponse {
        $attributes = $request->planAttributes();
        $attributes['sync_status'] = SubscriberSyncStatus::Pending->value;

        /** @var InternetPlan $plan */
        $plan = InternetPlan::query()->create($attributes);

        $syncResult = $syncService->syncPlan($plan);

        Inertia::flash('toast', [
            'type' => $syncResult['synced'] ? 'success' : 'warning',
            'message' => $syncResult['synced']
                ? sprintf('Internet plan "%s" created. %s', $plan->name, $syncResult['message'])
                : $syncResult['message'],
        ]);

        return back();
    }

    /**
     * Update an Internet Plan, push changes to `/ppp/profile`, and optionally kick active PPPoE sessions.
     */
    public function update(
        SaveInternetPlanRequest $request,
        InternetPlan $internetPlan,
        MikrotikPlanSyncService $syncService,
    ): RedirectResponse {
        $previousProfileName = $internetPlan->mikrotik_profile_name;
        $kickActiveSessions = $request->boolean('kick_active_sessions', false);

        $internetPlan->update($request->planAttributes());
        $internetPlan->refresh();

        $syncResult = $syncService->syncPlan(
            plan: $internetPlan,
            previousProfileName: $previousProfileName,
            kickActiveSubscribers: $kickActiveSessions,
        );

        Inertia::flash('toast', [
            'type' => $syncResult['synced'] ? 'success' : 'warning',
            'message' => $syncResult['synced']
                ? sprintf('Internet plan "%s" updated. %s', $internetPlan->name, $syncResult['message'])
                : $syncResult['message'],
        ]);

        return back();
    }

    /**
     * Quickly toggle an Internet Plan between Active and Inactive (Legacy).
     */
    public function toggleActive(InternetPlan $internetPlan): RedirectResponse
    {
        $nextActive = ! $internetPlan->is_active;

        $internetPlan->update([
            'is_active' => $nextActive,
            'is_public' => $nextActive ? $internetPlan->is_public : false,
        ]);

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => $nextActive
                ? sprintf('Internet plan "%s" marked active.', $internetPlan->name)
                : sprintf('Internet plan "%s" marked inactive (legacy).', $internetPlan->name),
        ]);

        return back();
    }

    /**
     * Retry syncing an Internet Plan's `/ppp/profile` to its target MikroTik router(s).
     */
    public function sync(
        InternetPlan $internetPlan,
        MikrotikPlanSyncService $syncService,
    ): RedirectResponse {
        $syncResult = $syncService->syncPlan($internetPlan);

        Inertia::flash('toast', [
            'type' => $syncResult['synced'] ? 'success' : 'error',
            'message' => $syncResult['message'],
        ]);

        return back();
    }

    /**
     * Delete an Internet Plan, enforcing subscriber reassignment first and opt-in MikroTik profile removal.
     */
    public function destroy(
        DeleteInternetPlanRequest $request,
        InternetPlan $internetPlan,
        MikrotikPlanSyncService $syncService,
    ): RedirectResponse {
        $assignedCount = $internetPlan->subscribers()->count();
        $reassignToId = $request->integer('reassign_to_plan_id') ?: null;
        $deleteFromRouter = $request->boolean('delete_from_router', false);

        if ($assignedCount > 0 && $reassignToId === null) {
            return back()->withErrors([
                'reassign_to_plan_id' => sprintf(
                    'Cannot delete "%s" while %d subscriber(s) are assigned. Select a replacement plan or mark it inactive.',
                    $internetPlan->name,
                    $assignedCount,
                ),
            ]);
        }

        $planName = $internetPlan->name;

        $routerMessage = null;
        $routerRemovedOk = true;

        if ($deleteFromRouter) {
            $removeResult = $syncService->removeProfileFromRouters($internetPlan);
            $routerRemovedOk = $removeResult['removed'];
            $routerMessage = $removeResult['message'];
        }

        DB::transaction(function () use ($internetPlan, $assignedCount, $reassignToId): void {
            if ($assignedCount > 0) {
                Subscriber::query()
                    ->where('internet_plan_id', $internetPlan->id)
                    ->update([
                        'internet_plan_id' => $reassignToId,
                        'sync_status' => SubscriberSyncStatus::Pending->value,
                    ]);
            }

            $internetPlan->delete();
        });

        $toastMessage = $routerMessage !== null
            ? $routerMessage
            : ($assignedCount > 0
                ? sprintf('Reassigned %d subscriber(s) and deleted "%s".', $assignedCount, $planName)
                : sprintf('Internet plan "%s" deleted (MikroTik profile kept).', $planName));

        Inertia::flash('toast', [
            'type' => $routerRemovedOk ? 'success' : 'warning',
            'message' => $toastMessage,
        ]);

        return back();
    }

    /**
     * Compute top-level catalog KPI metrics including estimated Monthly Recurring Revenue (MRR).
     *
     * @return array{
     *     active_plans: int,
     *     public_plans: int,
     *     assigned_subscribers: int,
     *     estimated_mrr: float
     * }
     */
    private function buildKpis(): array
    {
        $rawPlanRow = InternetPlan::query()
            ->selectRaw('
                COALESCE(SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END), 0) as active_plans,
                COALESCE(SUM(CASE WHEN is_active = 1 AND is_public = 1 THEN 1 ELSE 0 END), 0) as public_plans
            ')
            ->toBase()
            ->first();

        $planCounts = $rawPlanRow !== null ? get_object_vars($rawPlanRow) : [];

        $assignedSubscribers = Subscriber::query()
            ->whereNotNull('internet_plan_id')
            ->where('status', '!=', SubscriberStatus::Ignored->value)
            ->count();

        $estimatedMrr = (float) DB::table('subscribers')
            ->join('internet_plans', 'subscribers.internet_plan_id', '=', 'internet_plans.id')
            ->whereNull('subscribers.deleted_at')
            ->where('subscribers.status', SubscriberStatus::Active->value)
            ->where('subscribers.billing_type', SubscriberBillingType::Paid->value)
            ->selectRaw('COALESCE(SUM(COALESCE(subscribers.custom_monthly_fee, internet_plans.monthly_price)), 0) as mrr')
            ->value('mrr');

        return [
            'active_plans' => (int) ($planCounts['active_plans'] ?? 0),
            'public_plans' => (int) ($planCounts['public_plans'] ?? 0),
            'assigned_subscribers' => $assignedSubscribers,
            'estimated_mrr' => round($estimatedMrr, 2),
        ];
    }

    /**
     * Compute tab counts per category plus inactive plans.
     *
     * @return array<string, int>
     */
    private function buildCategoryCounts(): array
    {
        $rawRow = InternetPlan::query()
            ->selectRaw("
                COUNT(*) as all_count,
                COALESCE(SUM(CASE WHEN is_active = 1 AND category = 'residential' THEN 1 ELSE 0 END), 0) as residential_count,
                COALESCE(SUM(CASE WHEN is_active = 1 AND category = 'business' THEN 1 ELSE 0 END), 0) as business_count,
                COALESCE(SUM(CASE WHEN is_active = 1 AND category = 'promo' THEN 1 ELSE 0 END), 0) as promo_count,
                COALESCE(SUM(CASE WHEN is_active = 1 AND category = 'complimentary' THEN 1 ELSE 0 END), 0) as complimentary_count,
                COALESCE(SUM(CASE WHEN is_active = 0 THEN 1 ELSE 0 END), 0) as inactive_count
            ")
            ->toBase()
            ->first();

        $counts = $rawRow !== null ? get_object_vars($rawRow) : [];

        return [
            'all' => (int) ($counts['all_count'] ?? 0),
            'residential' => (int) ($counts['residential_count'] ?? 0),
            'business' => (int) ($counts['business_count'] ?? 0),
            'promo' => (int) ($counts['promo_count'] ?? 0),
            'complimentary' => (int) ($counts['complimentary_count'] ?? 0),
            'inactive' => (int) ($counts['inactive_count'] ?? 0),
        ];
    }
}
