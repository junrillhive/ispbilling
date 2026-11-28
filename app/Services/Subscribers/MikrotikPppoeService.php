<?php

namespace App\Services\Subscribers;

use App\Enums\SettingsTab;
use App\Enums\SubscriberStatus;
use App\Enums\SubscriberSyncStatus;
use App\Enums\SuspensionMode;
use App\Exceptions\MikrotikConnectionException;
use App\Models\InternetPlan;
use App\Models\MikrotikRouter;
use App\Models\Subscriber;
use App\Services\Mikrotik\MikrotikClient;
use App\Services\SettingsManager;

class MikrotikPppoeService
{
    public function __construct(
        public MikrotikClient $client,
        public ?SettingsManager $settingsManager = null,
    ) {}

    /**
     * Fetch PPPoE profiles and secrets from a MikroTik router and enrich them for interactive import preview.
     *
     * @return array{
     *     profiles: list<array{
     *         mikrotik_profile_name: string,
     *         suggested_name: string,
     *         rate_limit: string|null,
     *         download_mbps: int|null,
     *         upload_mbps: int|null,
     *         existing_plan_id: int|null,
     *         monthly_price: float
     *     }>,
     *     secrets: list<array{
     *         mikrotik_secret_id: string|null,
     *         pppoe_username: string,
     *         pppoe_password: string,
     *         profile_name: string,
     *         service: string,
     *         disabled: bool,
     *         remote_address: string|null,
     *         caller_id: string|null,
     *         comment: string,
     *         suggested_full_name: string,
     *         suggested_phone: string,
     *         suggested_action: string,
     *         existing_status: string|null,
     *         existing_subscriber_id: int|null
     *     }>
     * }
     */
    public function fetchImportPreview(MikrotikRouter $router): array
    {
        $rawProfiles = $this->client->execute($router, '/ppp/profile/print');
        $rawSecrets = $this->client->execute($router, '/ppp/secret/print');

        $existingPlans = InternetPlan::query()
            ->where(function ($query) use ($router): void {
                $query->where('mikrotik_router_id', $router->id)
                    ->orWhereNull('mikrotik_router_id');
            })
            ->orderByRaw('CASE WHEN mikrotik_router_id IS NULL THEN 1 ELSE 0 END')
            ->get()
            ->keyBy('mikrotik_profile_name');

        $existingSubscribers = Subscriber::query()
            ->where('mikrotik_router_id', $router->id)
            ->get(['id', 'pppoe_username', 'status'])
            ->keyBy(static fn (Subscriber $subscriber): string => strtolower($subscriber->pppoe_username));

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

            $profiles[] = [
                'mikrotik_profile_name' => $profileName,
                'suggested_name' => $matchedPlan !== null
                    ? $matchedPlan->name
                    : $this->humanizeProfileName($profileName),
                'rate_limit' => $rateLimit,
                'download_mbps' => $matchedPlan !== null && $matchedPlan->download_mbps !== null
                    ? $matchedPlan->download_mbps
                    : $downloadMbps,
                'upload_mbps' => $matchedPlan !== null && $matchedPlan->upload_mbps !== null
                    ? $matchedPlan->upload_mbps
                    : $uploadMbps,
                'existing_plan_id' => $matchedPlan?->id,
                'monthly_price' => $matchedPlan !== null ? (float) $matchedPlan->monthly_price : 0.0,
            ];
        }

        $secrets = [];

        foreach ($rawSecrets as $row) {
            $service = strtolower(trim((string) ($row['service'] ?? 'any')));

            if (! in_array($service, ['pppoe', 'any', ''], true)) {
                continue;
            }

            $username = trim((string) ($row['name'] ?? ''));

            if ($username === '') {
                continue;
            }

            $comment = trim((string) ($row['comment'] ?? ''));
            $parsedComment = $this->parseSecretComment($comment);
            $existing = $existingSubscribers->get(strtolower($username));

            $suggestedAction = 'waiting_list';

            if ($existing !== null) {
                $suggestedAction = 'skip';
            } elseif ($parsedComment['looks_complimentary']) {
                $suggestedAction = 'complimentary';
            } elseif ($parsedComment['looks_test']) {
                $suggestedAction = 'ignore';
            }

            $disabledRaw = strtolower((string) ($row['disabled'] ?? 'false'));
            $isDisabled = in_array($disabledRaw, ['true', 'yes', '1'], true);

            $secrets[] = [
                'mikrotik_secret_id' => isset($row['.id']) ? (string) $row['.id'] : null,
                'pppoe_username' => $username,
                'pppoe_password' => (string) ($row['password'] ?? ''),
                'profile_name' => trim((string) ($row['profile'] ?? 'default')),
                'service' => $service !== '' ? $service : 'pppoe',
                'disabled' => $isDisabled,
                'remote_address' => isset($row['remote-address']) && trim((string) $row['remote-address']) !== ''
                    ? trim((string) $row['remote-address'])
                    : null,
                'caller_id' => isset($row['caller-id']) && trim((string) $row['caller-id']) !== ''
                    ? trim((string) $row['caller-id'])
                    : null,
                'comment' => $comment,
                'suggested_full_name' => $parsedComment['full_name'],
                'suggested_phone' => $parsedComment['phone'],
                'suggested_action' => $suggestedAction,
                'existing_status' => $existing?->status->value,
                'existing_subscriber_id' => $existing?->id,
            ];
        }

        return [
            'profiles' => $profiles,
            'secrets' => $secrets,
        ];
    }

    /**
     * Push a subscriber's current PPPoE secret state to its assigned MikroTik router.
     * If the router is unreachable, records the sync error locally without throwing.
     *
     * @return array{synced: bool, message: string}
     */
    public function syncSubscriber(
        Subscriber $subscriber,
        ?string $previousUsername = null,
        bool $kickActiveSession = false,
    ): array {
        $subscriber->loadMissing(['router', 'internetPlan']);
        $router = $subscriber->router;

        if ($router === null) {
            $subscriber->update([
                'sync_status' => SubscriberSyncStatus::Failed,
                'last_sync_error' => 'No MikroTik router assigned.',
            ]);

            return [
                'synced' => false,
                'message' => 'No MikroTik router assigned to this subscriber.',
            ];
        }

        if ($subscriber->status === SubscriberStatus::Ignored) {
            return [
                'synced' => true,
                'message' => 'Ignored accounts are skipped from router provisioning.',
            ];
        }

        try {
            $payload = $this->buildSecretPayload($subscriber);
            $existingSecret = $this->findSecret(
                router: $router,
                username: $previousUsername ?? $subscriber->pppoe_username,
                secretId: $subscriber->mikrotik_secret_id,
            );

            $resolvedSecretId = $subscriber->mikrotik_secret_id;

            if ($existingSecret !== null && isset($existingSecret['.id'])) {
                $resolvedSecretId = (string) $existingSecret['.id'];
                $this->client->execute($router, '/ppp/secret/set', [
                    '.id' => $resolvedSecretId,
                    ...$payload,
                ]);

                if (
                    $this->isSwitchedToDisconnectionProfile($subscriber)
                    && $subscriber->static_remote_address !== null
                    && trim($subscriber->static_remote_address) !== ''
                ) {
                    $this->client->execute($router, '/ppp/secret/unset', [
                        '.id' => $resolvedSecretId,
                        'value-name' => 'remote-address',
                    ]);
                }
            } else {
                $addParams = [
                    'service' => 'pppoe',
                    ...$payload,
                ];

                $added = $this->client->execute($router, '/ppp/secret/add', $addParams);

                if (isset($added[0]['.id'])) {
                    $resolvedSecretId = (string) $added[0]['.id'];
                } elseif (isset($added[0]['ret'])) {
                    $resolvedSecretId = (string) $added[0]['ret'];
                } else {
                    $lookedUp = $this->findSecret($router, $subscriber->pppoe_username, null);
                    $resolvedSecretId = isset($lookedUp['.id']) ? (string) $lookedUp['.id'] : null;
                }
            }

            if ($kickActiveSession) {
                $this->removeActiveSessionsByUsername(
                    $router,
                    $previousUsername ?? $subscriber->pppoe_username,
                );

                if ($previousUsername !== null && $previousUsername !== $subscriber->pppoe_username) {
                    $this->removeActiveSessionsByUsername($router, $subscriber->pppoe_username);
                }
            }

            $subscriber->update([
                'mikrotik_secret_id' => $resolvedSecretId,
                'sync_status' => SubscriberSyncStatus::Synced,
                'last_synced_at' => now(),
                'last_sync_error' => null,
            ]);

            return [
                'synced' => true,
                'message' => sprintf('Synced PPPoE secret "%s" on %s.', $subscriber->pppoe_username, $router->name),
            ];
        } catch (MikrotikConnectionException $exception) {
            $subscriber->update([
                'sync_status' => SubscriberSyncStatus::Failed,
                'last_sync_error' => $exception->getMessage(),
            ]);

            return [
                'synced' => false,
                'message' => sprintf(
                    'Saved locally, but router sync failed (%s). Use Retry Sync once the router is reachable.',
                    $exception->getMessage(),
                ),
            ];
        }
    }

    /**
     * Kick any active `/ppp/active` session for a subscriber so the ONU reconnects immediately.
     *
     * @return array{kicked: bool, count: int, message: string}
     */
    public function kickSession(Subscriber $subscriber): array
    {
        $subscriber->loadMissing('router');
        $router = $subscriber->router;

        if ($router === null) {
            return [
                'kicked' => false,
                'count' => 0,
                'message' => 'No MikroTik router assigned.',
            ];
        }

        try {
            $removed = $this->removeActiveSessionsByUsername($router, $subscriber->pppoe_username);

            return [
                'kicked' => true,
                'count' => $removed,
                'message' => $removed > 0
                    ? sprintf('Disconnected %d active PPPoE session(s) for %s.', $removed, $subscriber->pppoe_username)
                    : sprintf('No active PPPoE session found for %s.', $subscriber->pppoe_username),
            ];
        } catch (MikrotikConnectionException $exception) {
            return [
                'kicked' => false,
                'count' => 0,
                'message' => 'Could not reach MikroTik router: '.$exception->getMessage(),
            ];
        }
    }

    /**
     * Remove a subscriber's `/ppp/secret` and active session from MikroTik when explicitly requested on deletion.
     *
     * @return array{removed: bool, message: string}
     */
    public function removeSecretFromRouter(Subscriber $subscriber): array
    {
        $subscriber->loadMissing('router');
        $router = $subscriber->router;

        if ($router === null) {
            return [
                'removed' => false,
                'message' => 'No MikroTik router assigned.',
            ];
        }

        try {
            $existing = $this->findSecret($router, $subscriber->pppoe_username, $subscriber->mikrotik_secret_id);

            if ($existing !== null && isset($existing['.id'])) {
                $this->client->execute($router, '/ppp/secret/remove', [
                    '.id' => (string) $existing['.id'],
                ]);
            }

            $this->removeActiveSessionsByUsername($router, $subscriber->pppoe_username);

            return [
                'removed' => true,
                'message' => sprintf('Removed PPPoE secret "%s" from %s.', $subscriber->pppoe_username, $router->name),
            ];
        } catch (MikrotikConnectionException $exception) {
            return [
                'removed' => false,
                'message' => sprintf(
                    'Subscriber archived locally, but could not remove secret from %s (%s).',
                    $router->name,
                    $exception->getMessage(),
                ),
            ];
        }
    }

    /**
     * Query `/ppp/active/print` across routers for live Online/Offline session telemetry.
     *
     * @param  iterable<MikrotikRouter>  $routers
     * @return array{
     *     sessions: array<string, array{
     *         address: string,
     *         caller_id: string,
     *         uptime: string,
     *         session_id: string|null
     *     }>,
     *     online_count: int,
     *     router_errors: array<int, string>
     * }
     */
    public function fetchActiveSessionsMap(iterable $routers): array
    {
        $sessions = [];
        $routerErrors = [];

        foreach ($routers as $router) {
            if (! $router->is_active) {
                continue;
            }

            try {
                $activeRows = $this->client->execute($router, '/ppp/active/print');

                foreach ($activeRows as $row) {
                    $username = strtolower(trim((string) ($row['name'] ?? '')));

                    if ($username === '') {
                        continue;
                    }

                    $key = $router->id.':'.$username;
                    $sessions[$key] = [
                        'address' => (string) ($row['address'] ?? ''),
                        'caller_id' => (string) ($row['caller-id'] ?? ''),
                        'uptime' => (string) ($row['uptime'] ?? '0s'),
                        'session_id' => isset($row['.id']) ? (string) $row['.id'] : null,
                    ];
                }
            } catch (MikrotikConnectionException $exception) {
                $routerErrors[$router->id] = $exception->getMessage();
            }
        }

        return [
            'sessions' => $sessions,
            'online_count' => count($sessions),
            'router_errors' => $routerErrors,
        ];
    }

    /**
     * Fetch live session telemetry for a single subscriber.
     *
     * @return array{
     *     online: bool,
     *     address?: string,
     *     caller_id?: string,
     *     uptime?: string,
     *     router_error?: string
     * }
     */
    public function fetchSingleSubscriberSession(Subscriber $subscriber): array
    {
        $subscriber->loadMissing('router');
        $router = $subscriber->router;

        if ($router === null || ! $router->is_active) {
            return ['online' => false];
        }

        $result = $this->fetchActiveSessionsMap([$router]);

        if (isset($result['router_errors'][$router->id])) {
            return [
                'online' => false,
                'router_error' => $result['router_errors'][$router->id],
            ];
        }

        $key = $router->id.':'.strtolower($subscriber->pppoe_username);
        $matched = $result['sessions'][$key] ?? null;

        if ($matched === null) {
            return ['online' => false];
        }

        return [
            'online' => true,
            'address' => $matched['address'],
            'caller_id' => $matched['caller_id'],
            'uptime' => $matched['uptime'],
        ];
    }

    /**
     * Build the RouterOS `/ppp/secret` parameter payload for a subscriber's current status.
     *
     * @return array<string, scalar>
     */
    private function buildSecretPayload(Subscriber $subscriber): array
    {
        $planProfile = $subscriber->internetPlan !== null
            ? $subscriber->internetPlan->mikrotik_profile_name
            : 'default';
        $disabled = 'no';
        $profile = $planProfile;

        if ($subscriber->status === SubscriberStatus::Disconnected) {
            $disabled = 'yes';
        } elseif ($subscriber->status === SubscriberStatus::Suspended) {
            if (
                $subscriber->suspension_mode === SuspensionMode::SwitchProfile
                && $subscriber->suspended_profile_name !== null
                && trim($subscriber->suspended_profile_name) !== ''
            ) {
                $disabled = 'no';
                $profile = trim($subscriber->suspended_profile_name);
            } else {
                $disabled = 'yes';
            }
        }

        $commentParts = [$subscriber->account_number];

        if ($subscriber->full_name !== null && trim($subscriber->full_name) !== '') {
            $commentParts[] = trim($subscriber->full_name);
        }

        $payload = [
            'name' => $subscriber->pppoe_username,
            'profile' => $profile,
            'disabled' => $disabled,
            'comment' => implode(' | ', $commentParts),
        ];

        if ($subscriber->pppoe_password !== null && $subscriber->pppoe_password !== '') {
            $payload['password'] = $subscriber->pppoe_password;
        }

        if (
            ! $this->isSwitchedToDisconnectionProfile($subscriber)
            && $subscriber->static_remote_address !== null
            && trim($subscriber->static_remote_address) !== ''
        ) {
            $payload['remote-address'] = trim($subscriber->static_remote_address);
        }

        return $payload;
    }

    /**
     * Determine whether a subscriber is suspended via switch_profile (e.g. PaymentDisconnection).
     */
    private function isSwitchedToDisconnectionProfile(Subscriber $subscriber): bool
    {
        return $subscriber->status === SubscriberStatus::Suspended
            && $subscriber->suspension_mode === SuspensionMode::SwitchProfile
            && $subscriber->suspended_profile_name !== null
            && trim($subscriber->suspended_profile_name) !== '';
    }

    /**
     * Collect lowercase disconnection profile names that should be hidden from Internet Plan imports.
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
     * Locate an existing `/ppp/secret` row on RouterOS by `.id` or `name`.
     *
     * @return array<string, mixed>|null
     */
    private function findSecret(
        MikrotikRouter $router,
        string $username,
        ?string $secretId,
    ): ?array {
        if (! $router->protocol->isRest()) {
            $byName = $this->client->execute($router, '/ppp/secret/print', [
                '?name' => $username,
            ]);

            if (isset($byName[0])) {
                return $byName[0];
            }
        }

        $allSecrets = $this->client->execute($router, '/ppp/secret/print');

        foreach ($allSecrets as $row) {
            if ($secretId !== null && isset($row['.id']) && (string) $row['.id'] === $secretId) {
                return $row;
            }

            if (isset($row['name']) && strcasecmp((string) $row['name'], $username) === 0) {
                return $row;
            }
        }

        return null;
    }

    /**
     * Remove all active `/ppp/active` sessions matching a PPPoE username.
     */
    private function removeActiveSessionsByUsername(MikrotikRouter $router, string $username): int
    {
        $rows = ! $router->protocol->isRest()
            ? $this->client->execute($router, '/ppp/active/print', ['?name' => $username])
            : $this->client->execute($router, '/ppp/active/print');

        $removedCount = 0;

        foreach ($rows as $row) {
            if (! isset($row['.id'])) {
                continue;
            }

            if (isset($row['name']) && strcasecmp((string) $row['name'], $username) !== 0) {
                continue;
            }

            $this->client->execute($router, '/ppp/active/remove', [
                '.id' => (string) $row['.id'],
            ]);
            $removedCount++;
        }

        return $removedCount;
    }

    /**
     * Parse RouterOS `rate-limit` expressions like `50M/50M` or `20M/100M 30M/150M` into `[uploadMbps, downloadMbps]`.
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
     * Turn a raw RouterOS profile identifier (`plan-100mbps`) into a readable plan title.
     */
    private function humanizeProfileName(string $profileName): string
    {
        $cleaned = str_replace(['_', '-'], ' ', trim($profileName));

        return ucwords($cleaned);
    }

    /**
     * Extract potential customer name, mobile number, and free/test hints from a RouterOS secret comment.
     *
     * @return array{full_name: string, phone: string, looks_complimentary: bool, looks_test: bool}
     */
    private function parseSecretComment(string $comment): array
    {
        if ($comment === '') {
            return [
                'full_name' => '',
                'phone' => '',
                'looks_complimentary' => false,
                'looks_test' => false,
            ];
        }

        $lower = strtolower($comment);
        $looksComplimentary = (bool) preg_match('/\b(free|employee|staff|complimentary|internal|office|owner)\b/', $lower);
        $looksTest = (bool) preg_match('/\b(test|testing|demo|temp|dummy)\b/', $lower);

        $phone = '';
        if (preg_match('/(\+?639\d{9}|09\d{9})/', $comment, $phoneMatch)) {
            $phone = $phoneMatch[1];
        }

        $segments = array_values(array_filter(
            array_map('trim', preg_split('/[|\/\-–]+/', $comment) ?: []),
            static fn (string $segment): bool => $segment !== '',
        ));

        $candidateName = '';

        foreach ($segments as $segment) {
            if (preg_match('/^(sub-\d+|\+?639\d{9}|09\d{9})$/i', $segment)) {
                continue;
            }

            if (preg_match('/^(free|employee|staff|test|testing)$/i', $segment)) {
                continue;
            }

            $candidateName = $segment;
            break;
        }

        return [
            'full_name' => mb_substr($candidateName, 0, 160),
            'phone' => $phone,
            'looks_complimentary' => $looksComplimentary,
            'looks_test' => $looksTest,
        ];
    }
}
