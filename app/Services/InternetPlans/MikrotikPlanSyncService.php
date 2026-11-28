<?php

namespace App\Services\InternetPlans;

use App\Enums\InternetPlanCategory;
use App\Enums\SettingsTab;
use App\Enums\SubscriberStatus;
use App\Enums\SubscriberSyncStatus;
use App\Exceptions\MikrotikConnectionException;
use App\Models\InternetPlan;
use App\Models\MikrotikRouter;
use App\Models\Subscriber;
use App\Services\Mikrotik\MikrotikClient;
use App\Services\SettingsManager;

class MikrotikPlanSyncService
{
    public function __construct(
        public MikrotikClient $client,
        public ?SettingsManager $settingsManager = null,
    ) {}

    /**
     * Fetch `/ppp/profile` entries from a MikroTik router and enrich them for import preview.
     *
     * @return list<array{
     *     mikrotik_profile_id: string|null,
     *     mikrotik_profile_name: string,
     *     suggested_name: string,
     *     category: string,
     *     rate_limit: string|null,
     *     download_mbps: int|null,
     *     upload_mbps: int|null,
     *     monthly_price: float,
     *     is_public: bool,
     *     existing_plan_id: int|null
     * }>
     */
    public function fetchProfilesPreview(MikrotikRouter $router): array
    {
        $rawProfiles = $this->client->execute($router, '/ppp/profile/print');

        $existingPlans = InternetPlan::query()
            ->where(static function ($query) use ($router): void {
                $query->where('mikrotik_router_id', $router->id)
                    ->orWhereNull('mikrotik_router_id');
            })
            ->orderByRaw('CASE WHEN mikrotik_router_id IS NULL THEN 1 ELSE 0 END')
            ->get()
            ->keyBy('mikrotik_profile_name');

        $profiles = [];
        $excludedDisconnectionProfiles = $this->excludedDisconnectionProfiles($router);

        foreach ($rawProfiles as $row) {
            $profileName = trim((string) ($row['name'] ?? ''));

            if (
                $profileName === ''
                || in_array($profileName, ['default', 'default-encryption'], true)
                || in_array(strtolower($profileName), $excludedDisconnectionProfiles, true)
            ) {
                continue;
            }

            $rateLimit = isset($row['rate-limit']) && trim((string) $row['rate-limit']) !== ''
                ? trim((string) $row['rate-limit'])
                : null;

            [$uploadMbps, $downloadMbps] = $this->parseRateLimitMbps($rateLimit);
            $matchedPlan = $existingPlans->get($profileName);

            $suggestedCategory = $matchedPlan !== null
                ? $matchedPlan->category->value
                : $this->guessCategory($profileName);

            $profiles[] = [
                'mikrotik_profile_id' => isset($row['.id']) ? (string) $row['.id'] : null,
                'mikrotik_profile_name' => $profileName,
                'suggested_name' => $matchedPlan !== null
                    ? $matchedPlan->name
                    : $this->humanizeProfileName($profileName),
                'category' => $suggestedCategory,
                'rate_limit' => $rateLimit,
                'download_mbps' => $matchedPlan !== null && $matchedPlan->download_mbps !== null
                    ? $matchedPlan->download_mbps
                    : $downloadMbps,
                'upload_mbps' => $matchedPlan !== null && $matchedPlan->upload_mbps !== null
                    ? $matchedPlan->upload_mbps
                    : $uploadMbps,
                'monthly_price' => $matchedPlan !== null ? (float) $matchedPlan->monthly_price : 0.0,
                'is_public' => $matchedPlan !== null
                    ? $matchedPlan->is_public
                    : ($suggestedCategory !== InternetPlanCategory::Complimentary->value),
                'existing_plan_id' => $matchedPlan?->id,
            ];
        }

        return $profiles;
    }

    /**
     * Collect lowercase disconnection profile names that must not appear as importable internet plans.
     *
     * @return list<string>
     */
    private function excludedDisconnectionProfiles(MikrotikRouter $router): array
    {
        $names = [];

        if ($router->disconnection_profile_name !== null && trim($router->disconnection_profile_name) !== '') {
            $names[] = strtolower(trim($router->disconnection_profile_name));
        }

        $settings = ($this->settingsManager ?? app(SettingsManager::class))->all();
        $globalProfile = trim((string) ($settings[SettingsTab::Billing->value]['overdue_suspended_profile_name'] ?? ''));

        if ($globalProfile !== '') {
            $names[] = strtolower($globalProfile);
        }

        return array_values(array_unique($names));
    }

    /**
     * Push an InternetPlan's `name` and `rate-limit` to its scoped router or all active routers (for Global plans).
     * Never overwrites existing WinBox `local-address`, `remote-address`, `dns-server`, or queues.
     *
     * @return array{synced: bool, kicked_count: int, message: string}
     */
    public function syncPlan(
        InternetPlan $plan,
        ?string $previousProfileName = null,
        bool $kickActiveSubscribers = false,
    ): array {
        $routers = $this->resolveTargetRouters($plan);

        if ($routers === []) {
            $plan->update([
                'sync_status' => SubscriberSyncStatus::NotSynced,
                'last_sync_error' => null,
            ]);

            return [
                'synced' => true,
                'kicked_count' => 0,
                'message' => sprintf('Saved "%s" locally (no active MikroTik routers configured yet).', $plan->name),
            ];
        }

        $payload = [
            'name' => $plan->mikrotik_profile_name,
        ];

        $resolvedRateLimit = $plan->resolvedRateLimit();

        if ($resolvedRateLimit !== null) {
            $payload['rate-limit'] = $resolvedRateLimit;
        }

        $errors = [];
        $kickedCount = 0;
        $storedProfileId = $plan->mikrotik_profile_id;
        $isSingleRouter = $plan->mikrotik_router_id !== null;

        foreach ($routers as $router) {
            try {
                $existing = $this->findProfile(
                    router: $router,
                    profileName: $previousProfileName ?? $plan->mikrotik_profile_name,
                    profileId: $isSingleRouter ? $plan->mikrotik_profile_id : null,
                );

                if ($existing !== null && isset($existing['.id'])) {
                    $resolvedId = (string) $existing['.id'];
                    $this->client->execute($router, '/ppp/profile/set', [
                        '.id' => $resolvedId,
                        ...$payload,
                    ]);

                    if ($isSingleRouter) {
                        $storedProfileId = $resolvedId;
                    }
                } else {
                    $added = $this->client->execute($router, '/ppp/profile/add', $payload);

                    if ($isSingleRouter) {
                        if (isset($added[0]['.id'])) {
                            $storedProfileId = (string) $added[0]['.id'];
                        } elseif (isset($added[0]['ret'])) {
                            $storedProfileId = (string) $added[0]['ret'];
                        } else {
                            $lookedUp = $this->findProfile($router, $plan->mikrotik_profile_name, null);
                            $storedProfileId = isset($lookedUp['.id']) ? (string) $lookedUp['.id'] : null;
                        }
                    }
                }

                if ($kickActiveSubscribers) {
                    $kickedCount += $this->kickActiveSessionsForPlanOnRouter($plan, $router);
                }
            } catch (MikrotikConnectionException $exception) {
                $errors[] = sprintf('%s: %s', $router->name, $exception->getMessage());
            }
        }

        if ($errors !== []) {
            $errorText = implode(' | ', $errors);
            $plan->update([
                'mikrotik_profile_id' => $storedProfileId,
                'sync_status' => SubscriberSyncStatus::Failed,
                'last_sync_error' => $errorText,
            ]);

            return [
                'synced' => false,
                'kicked_count' => $kickedCount,
                'message' => sprintf(
                    'Plan saved locally, but router sync failed (%s). Use Retry Sync once reachable.',
                    $errorText,
                ),
            ];
        }

        $plan->update([
            'mikrotik_profile_id' => $storedProfileId,
            'sync_status' => SubscriberSyncStatus::Synced,
            'last_synced_at' => now(),
            'last_sync_error' => null,
        ]);

        $targetLabel = $isSingleRouter
            ? $routers[0]->name
            : sprintf('%d active router(s)', count($routers));

        $kickSuffix = $kickActiveSubscribers && $kickedCount > 0
            ? sprintf(' Reconnected %d active PPPoE session(s).', $kickedCount)
            : '';

        return [
            'synced' => true,
            'kicked_count' => $kickedCount,
            'message' => sprintf(
                'Synced PPP profile "%s" to %s.%s',
                $plan->mikrotik_profile_name,
                $targetLabel,
                $kickSuffix,
            ),
        ];
    }

    /**
     * Remove a plan's `/ppp/profile` from its scoped router or all active routers when explicitly requested.
     *
     * @return array{removed: bool, message: string}
     */
    public function removeProfileFromRouters(InternetPlan $plan): array
    {
        $routers = $this->resolveTargetRouters($plan);

        if ($routers === []) {
            return [
                'removed' => true,
                'message' => 'Plan deleted locally.',
            ];
        }

        $errors = [];
        $isSingleRouter = $plan->mikrotik_router_id !== null;

        foreach ($routers as $router) {
            try {
                $existing = $this->findProfile(
                    router: $router,
                    profileName: $plan->mikrotik_profile_name,
                    profileId: $isSingleRouter ? $plan->mikrotik_profile_id : null,
                );

                if ($existing !== null && isset($existing['.id'])) {
                    $this->client->execute($router, '/ppp/profile/remove', [
                        '.id' => (string) $existing['.id'],
                    ]);
                }
            } catch (MikrotikConnectionException $exception) {
                $errors[] = sprintf('%s: %s', $router->name, $exception->getMessage());
            }
        }

        if ($errors !== []) {
            return [
                'removed' => false,
                'message' => sprintf(
                    'Plan deleted locally, but could not remove /ppp/profile from router (%s).',
                    implode(' | ', $errors),
                ),
            ];
        }

        return [
            'removed' => true,
            'message' => sprintf('Plan deleted and /ppp/profile "%s" removed from MikroTik.', $plan->mikrotik_profile_name),
        ];
    }

    /**
     * Resolve the MikroTik routers targeted by a plan (either its scoped router or all active routers).
     *
     * @return list<MikrotikRouter>
     */
    private function resolveTargetRouters(InternetPlan $plan): array
    {
        if ($plan->mikrotik_router_id !== null) {
            $plan->loadMissing('router');

            return $plan->router !== null ? [$plan->router] : [];
        }

        return array_values(
            MikrotikRouter::query()
                ->where('is_active', true)
                ->orderBy('id')
                ->get()
                ->all(),
        );
    }

    /**
     * Locate a `/ppp/profile` record on RouterOS by `.id` or `name`.
     *
     * @return array<string, mixed>|null
     */
    private function findProfile(
        MikrotikRouter $router,
        string $profileName,
        ?string $profileId,
    ): ?array {
        if (! $router->protocol->isRest()) {
            $byName = $this->client->execute($router, '/ppp/profile/print', [
                '?name' => $profileName,
            ]);

            if (isset($byName[0])) {
                return $byName[0];
            }
        }

        $allProfiles = $this->client->execute($router, '/ppp/profile/print');

        foreach ($allProfiles as $row) {
            if ($profileId !== null && isset($row['.id']) && (string) $row['.id'] === $profileId) {
                return $row;
            }

            if (isset($row['name']) && strcasecmp((string) $row['name'], $profileName) === 0) {
                return $row;
            }
        }

        return null;
    }

    /**
     * Kick all active `/ppp/active` sessions on a router belonging to active subscribers on this plan.
     */
    private function kickActiveSessionsForPlanOnRouter(InternetPlan $plan, MikrotikRouter $router): int
    {
        $usernames = Subscriber::query()
            ->where('internet_plan_id', $plan->id)
            ->where('mikrotik_router_id', $router->id)
            ->where('status', SubscriberStatus::Active->value)
            ->pluck('pppoe_username')
            ->map(static fn (string $u): string => strtolower($u))
            ->flip();

        if ($usernames->isEmpty()) {
            return 0;
        }

        $activeRows = $this->client->execute($router, '/ppp/active/print');
        $kicked = 0;

        foreach ($activeRows as $row) {
            if (! isset($row['.id'], $row['name'])) {
                continue;
            }

            $activeName = strtolower(trim((string) $row['name']));

            if (! $usernames->has($activeName)) {
                continue;
            }

            $this->client->execute($router, '/ppp/active/remove', [
                '.id' => (string) $row['.id'],
            ]);
            $kicked++;
        }

        return $kicked;
    }

    /**
     * Parse RouterOS `rate-limit` expressions like `50M/100M` into `[uploadMbps, downloadMbps]`.
     *
     * @return array{0: int|null, 1: int|null}
     */
    private function parseRateLimitMbps(?string $rateLimit): array
    {
        if ($rateLimit === null || trim($rateLimit) === '') {
            return [null, null];
        }

        $primaryToken = explode(' ', trim($rateLimit))[0];
        $parts = explode('/', $primaryToken);

        if (count($parts) < 2) {
            return [null, null];
        }

        return [
            $this->rateTokenToMbps($parts[0]),
            $this->rateTokenToMbps($parts[1]),
        ];
    }

    /**
     * Convert a RouterOS speed token (`100M`, `51200k`, `1G`) into integer Mbps.
     */
    private function rateTokenToMbps(string $token): ?int
    {
        if (! preg_match('/^(\d+(?:\.\d+)?)([kKmMgG])?$/', trim($token), $matches)) {
            return null;
        }

        $number = (float) $matches[1];
        $unit = strtolower($matches[2] ?? '');

        $mbps = match ($unit) {
            'g' => $number * 1000,
            'm' => $number,
            'k' => $number / 1000,
            default => $number / 1_000_000,
        };

        return $mbps >= 1 ? (int) round($mbps) : null;
    }

    /**
     * Turn a raw RouterOS profile identifier into a readable plan name.
     */
    private function humanizeProfileName(string $profileName): string
    {
        return ucwords(str_replace(['_', '-'], ' ', trim($profileName)));
    }

    /**
     * Guess an initial category from a RouterOS profile name.
     */
    private function guessCategory(string $profileName): string
    {
        $lower = strtolower($profileName);

        if (preg_match('/\b(biz|business|corp|corporate|enterprise|sme)\b/', $lower)) {
            return InternetPlanCategory::Business->value;
        }

        if (preg_match('/\b(promo|special|starter)\b/', $lower)) {
            return InternetPlanCategory::Promo->value;
        }

        if (preg_match('/\b(free|staff|employee|internal|office|complimentary|vip)\b/', $lower)) {
            return InternetPlanCategory::Complimentary->value;
        }

        return InternetPlanCategory::Residential->value;
    }
}
