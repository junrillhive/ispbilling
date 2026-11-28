<?php

namespace App\Http\Controllers\Subscribers;

use App\Enums\SettingsTab;
use App\Enums\SubscriberBillingType;
use App\Enums\SubscriberStatus;
use App\Enums\SubscriberSyncStatus;
use App\Exceptions\MikrotikConnectionException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Subscribers\CommitMikrotikImportRequest;
use App\Http\Requests\Subscribers\PreviewMikrotikImportRequest;
use App\Models\InternetPlan;
use App\Models\MikrotikRouter;
use App\Models\Subscriber;
use App\Services\SettingsManager;
use App\Services\Subscribers\MikrotikPppoeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

class SubscriberImportController extends Controller
{
    /**
     * Fetch PPPoE profiles and secrets from a selected MikroTik router for interactive import preview.
     */
    public function preview(
        PreviewMikrotikImportRequest $request,
        MikrotikPppoeService $pppoeService,
    ): JsonResponse {
        /** @var MikrotikRouter $router */
        $router = MikrotikRouter::query()->findOrFail($request->integer('mikrotik_router_id'));

        try {
            $preview = $pppoeService->fetchImportPreview($router);

            return response()->json([
                'ok' => true,
                'router' => [
                    'id' => $router->id,
                    'name' => $router->name,
                    'host' => $router->host,
                ],
                'profiles' => $preview['profiles'],
                'secrets' => $preview['secrets'],
            ]);
        } catch (MikrotikConnectionException $exception) {
            return response()->json([
                'ok' => false,
                'message' => $exception->getMessage(),
            ], 422);
        }
    }

    /**
     * Persist selected PPPoE profiles as Internet Plans and import selected PPPoE secrets into the Waiting List or Ignored list.
     */
    public function commit(
        CommitMikrotikImportRequest $request,
        SettingsManager $settingsManager,
    ): RedirectResponse {
        /** @var array<string, mixed> $validated */
        $validated = $request->validated();
        $routerId = (int) $validated['mikrotik_router_id'];

        $subscriberSettings = $settingsManager->all()[SettingsTab::Subscribers->value];
        $prefix = (string) ($subscriberSettings['account_number_prefix'] ?? 'SUB-');
        $padding = (int) ($subscriberSettings['account_number_padding'] ?? 5);

        $importedWaiting = 0;
        $importedComplimentary = 0;
        $importedIgnored = 0;
        $syncedPlans = 0;

        DB::transaction(function () use (
            $validated,
            $routerId,
            $prefix,
            $padding,
            &$importedWaiting,
            &$importedComplimentary,
            &$importedIgnored,
            &$syncedPlans,
        ): void {
            /** @var list<array<string, mixed>> $profilesInput */
            $profilesInput = $validated['profiles'] ?? [];

            foreach ($profilesInput as $profileData) {
                if (! filter_var($profileData['import'], FILTER_VALIDATE_BOOLEAN)) {
                    continue;
                }

                $profileName = trim((string) $profileData['mikrotik_profile_name']);

                $existingPlan = InternetPlan::query()
                    ->where('mikrotik_profile_name', $profileName)
                    ->where(static function ($query) use ($routerId): void {
                        $query->where('mikrotik_router_id', $routerId)
                            ->orWhereNull('mikrotik_router_id');
                    })
                    ->orderByRaw('CASE WHEN mikrotik_router_id IS NULL THEN 1 ELSE 0 END')
                    ->first();

                if ($existingPlan !== null) {
                    $existingPlan->update([
                        'name' => trim((string) $profileData['name']),
                        'monthly_price' => (float) $profileData['monthly_price'],
                        'download_mbps' => isset($profileData['download_mbps']) ? (int) $profileData['download_mbps'] : $existingPlan->download_mbps,
                        'upload_mbps' => isset($profileData['upload_mbps']) ? (int) $profileData['upload_mbps'] : $existingPlan->upload_mbps,
                        'rate_limit' => isset($profileData['rate_limit']) && trim((string) $profileData['rate_limit']) !== ''
                            ? trim((string) $profileData['rate_limit'])
                            : $existingPlan->rate_limit,
                    ]);
                } else {
                    InternetPlan::query()->create([
                        'mikrotik_router_id' => $routerId,
                        'name' => trim((string) $profileData['name']),
                        'code' => strtoupper(preg_replace('/[^A-Za-z0-9]+/', '-', $profileName) ?? $profileName),
                        'mikrotik_profile_name' => $profileName,
                        'download_mbps' => isset($profileData['download_mbps']) ? (int) $profileData['download_mbps'] : null,
                        'upload_mbps' => isset($profileData['upload_mbps']) ? (int) $profileData['upload_mbps'] : null,
                        'rate_limit' => isset($profileData['rate_limit']) && trim((string) $profileData['rate_limit']) !== ''
                            ? trim((string) $profileData['rate_limit'])
                            : null,
                        'monthly_price' => (float) $profileData['monthly_price'],
                        'is_active' => true,
                    ]);
                }

                $syncedPlans++;
            }

            $plansByProfile = InternetPlan::query()
                ->where(static function ($query) use ($routerId): void {
                    $query->where('mikrotik_router_id', $routerId)
                        ->orWhereNull('mikrotik_router_id');
                })
                ->orderByRaw('CASE WHEN mikrotik_router_id IS NULL THEN 1 ELSE 0 END')
                ->get()
                ->keyBy('mikrotik_profile_name');

            $existingUsernames = Subscriber::query()
                ->where('mikrotik_router_id', $routerId)
                ->pluck('pppoe_username')
                ->map(static fn (string $u): string => strtolower($u))
                ->flip();

            /** @var list<array<string, mixed>> $secretsInput */
            $secretsInput = $validated['secrets'] ?? [];

            foreach ($secretsInput as $secretData) {
                $action = (string) $secretData['action'];

                if ($action === 'skip') {
                    continue;
                }

                $username = trim((string) $secretData['pppoe_username']);

                if ($username === '' || $existingUsernames->has(strtolower($username))) {
                    continue;
                }

                $existingUsernames->put(strtolower($username), true);

                $profileName = trim((string) $secretData['profile_name']);
                $matchedPlan = $plansByProfile->get($profileName);

                $status = $action === 'ignore'
                    ? SubscriberStatus::Ignored
                    : SubscriberStatus::PendingOnboarding;

                $billingType = $action === 'complimentary'
                    ? SubscriberBillingType::Complimentary
                    : SubscriberBillingType::Paid;

                $syncStatus = $action === 'ignore'
                    ? SubscriberSyncStatus::NotSynced
                    : SubscriberSyncStatus::Synced;

                $fullName = isset($secretData['full_name']) && trim((string) $secretData['full_name']) !== ''
                    ? trim((string) $secretData['full_name'])
                    : null;

                $phone = isset($secretData['phone']) && trim((string) $secretData['phone']) !== ''
                    ? trim((string) $secretData['phone'])
                    : null;

                $comment = isset($secretData['comment']) && trim((string) $secretData['comment']) !== ''
                    ? trim((string) $secretData['comment'])
                    : null;

                Subscriber::query()->create([
                    'account_number' => Subscriber::nextAccountNumber($prefix, $padding),
                    'mikrotik_router_id' => $routerId,
                    'internet_plan_id' => $matchedPlan?->id,
                    'status' => $status,
                    'billing_type' => $billingType,
                    'full_name' => $fullName,
                    'phone' => $phone,
                    'notes' => $comment,
                    'pppoe_username' => $username,
                    'pppoe_password' => isset($secretData['pppoe_password']) && (string) $secretData['pppoe_password'] !== ''
                        ? (string) $secretData['pppoe_password']
                        : null,
                    'mikrotik_secret_id' => isset($secretData['mikrotik_secret_id']) && trim((string) $secretData['mikrotik_secret_id']) !== ''
                        ? trim((string) $secretData['mikrotik_secret_id'])
                        : null,
                    'static_remote_address' => isset($secretData['remote_address']) && trim((string) $secretData['remote_address']) !== ''
                        ? trim((string) $secretData['remote_address'])
                        : null,
                    'mac_address' => isset($secretData['caller_id']) && trim((string) $secretData['caller_id']) !== ''
                        ? trim((string) $secretData['caller_id'])
                        : null,
                    'sync_status' => $syncStatus,
                    'last_synced_at' => $action === 'ignore' ? null : now(),
                ]);

                if ($action === 'ignore') {
                    $importedIgnored++;
                } elseif ($action === 'complimentary') {
                    $importedComplimentary++;
                } else {
                    $importedWaiting++;
                }
            }
        });

        $totalWaiting = $importedWaiting + $importedComplimentary;

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => sprintf(
                'Imported %d account(s) to Waiting List (%d Free/Employee), %d ignored, and synced %d PPP profile(s).',
                $totalWaiting,
                $importedComplimentary,
                $importedIgnored,
                $syncedPlans,
            ),
        ]);

        return to_route('subscribers.index', $totalWaiting > 0 ? ['tab' => 'waiting_list'] : []);
    }
}
