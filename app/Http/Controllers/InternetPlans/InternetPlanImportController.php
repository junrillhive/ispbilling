<?php

namespace App\Http\Controllers\InternetPlans;

use App\Enums\SettingsTab;
use App\Enums\SubscriberSyncStatus;
use App\Exceptions\MikrotikConnectionException;
use App\Http\Controllers\Controller;
use App\Http\Requests\InternetPlans\CommitProfileImportRequest;
use App\Http\Requests\Subscribers\PreviewMikrotikImportRequest;
use App\Models\InternetPlan;
use App\Models\MikrotikRouter;
use App\Services\InternetPlans\MikrotikPlanSyncService;
use App\Services\SettingsManager;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

class InternetPlanImportController extends Controller
{
    /**
     * Fetch `/ppp/profile` entries from a MikroTik router for interactive import preview.
     */
    public function preview(
        PreviewMikrotikImportRequest $request,
        MikrotikPlanSyncService $syncService,
    ): JsonResponse {
        /** @var MikrotikRouter $router */
        $router = MikrotikRouter::query()->findOrFail($request->integer('mikrotik_router_id'));

        try {
            $profiles = $syncService->fetchProfilesPreview($router);

            return response()->json([
                'ok' => true,
                'router' => [
                    'id' => $router->id,
                    'name' => $router->name,
                    'host' => $router->host,
                ],
                'profiles' => $profiles,
            ]);
        } catch (MikrotikConnectionException $exception) {
            return response()->json([
                'ok' => false,
                'message' => $exception->getMessage(),
            ], 422);
        }
    }

    /**
     * Bulk create or update selected MikroTik `/ppp/profile` entries as Internet Plans.
     */
    public function commit(
        CommitProfileImportRequest $request,
        SettingsManager $settingsManager,
    ): RedirectResponse {
        /** @var array<string, mixed> $validated */
        $validated = $request->validated();
        $scope = (string) $validated['scope'];
        $targetRouterId = $scope === 'global' ? null : (int) $validated['mikrotik_router_id'];

        $planSettings = $settingsManager->all()[SettingsTab::InternetPlans->value];
        $defaultCycle = (string) ($planSettings['default_billing_cycle'] ?? 'monthly');

        $createdCount = 0;
        $updatedCount = 0;

        DB::transaction(function () use (
            $validated,
            $targetRouterId,
            $defaultCycle,
            &$createdCount,
            &$updatedCount,
        ): void {
            /** @var list<array<string, mixed>> $profiles */
            $profiles = $validated['profiles'] ?? [];

            foreach ($profiles as $row) {
                if (! filter_var($row['import'], FILTER_VALIDATE_BOOLEAN)) {
                    continue;
                }

                $profileName = trim((string) $row['mikrotik_profile_name']);

                $existing = InternetPlan::query()
                    ->where('mikrotik_profile_name', $profileName)
                    ->where(static function ($query) use ($targetRouterId): void {
                        if ($targetRouterId === null) {
                            $query->whereNull('mikrotik_router_id');
                        } else {
                            $query->where('mikrotik_router_id', $targetRouterId);
                        }
                    })
                    ->first();

                $payload = [
                    'name' => trim((string) $row['name']),
                    'category' => (string) $row['category'],
                    'mikrotik_profile_id' => isset($row['mikrotik_profile_id']) && trim((string) $row['mikrotik_profile_id']) !== ''
                        ? trim((string) $row['mikrotik_profile_id'])
                        : null,
                    'download_mbps' => isset($row['download_mbps']) && $row['download_mbps'] !== ''
                        ? (int) $row['download_mbps']
                        : null,
                    'upload_mbps' => isset($row['upload_mbps']) && $row['upload_mbps'] !== ''
                        ? (int) $row['upload_mbps']
                        : null,
                    'rate_limit' => isset($row['rate_limit']) && trim((string) $row['rate_limit']) !== ''
                        ? trim((string) $row['rate_limit'])
                        : null,
                    'monthly_price' => (float) $row['monthly_price'],
                    'is_public' => filter_var($row['is_public'], FILTER_VALIDATE_BOOLEAN),
                    'sync_status' => SubscriberSyncStatus::Synced->value,
                    'last_synced_at' => now(),
                    'last_sync_error' => null,
                ];

                if ($existing !== null) {
                    $existing->update($payload);
                    $updatedCount++;
                } else {
                    InternetPlan::query()->create([
                        ...$payload,
                        'mikrotik_router_id' => $targetRouterId,
                        'code' => strtoupper(preg_replace('/[^A-Za-z0-9]+/', '-', $profileName) ?? $profileName),
                        'mikrotik_profile_name' => $profileName,
                        'billing_cycle' => $defaultCycle,
                        'is_active' => true,
                    ]);
                    $createdCount++;
                }
            }
        });

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => sprintf(
                'Imported %d new Internet Plan(s) and updated %d existing plan(s).',
                $createdCount,
                $updatedCount,
            ),
        ]);

        return to_route('internet-plans.index');
    }
}
