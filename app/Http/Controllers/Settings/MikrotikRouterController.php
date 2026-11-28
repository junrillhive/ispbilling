<?php

namespace App\Http\Controllers\Settings;

use App\Enums\SettingsTab;
use App\Exceptions\MikrotikConnectionException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Settings\SaveMikrotikRouterRequest;
use App\Http\Requests\Settings\TestMikrotikConnectionRequest;
use App\Models\MikrotikRouter;
use App\Models\Setting;
use App\Services\Mikrotik\MikrotikClient;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

class MikrotikRouterController extends Controller
{
    /**
     * Store a newly configured MikroTik router.
     */
    public function store(SaveMikrotikRouterRequest $request): RedirectResponse
    {
        $attributes = $request->routerAttributes();

        DB::transaction(function () use ($attributes): void {
            $hasExistingRouters = MikrotikRouter::query()->exists();
            $shouldBeDefault = (bool) $attributes['is_default'] || ! $hasExistingRouters;

            if ($shouldBeDefault) {
                MikrotikRouter::query()->where('is_default', true)->update(['is_default' => false]);
            }

            $attributes['is_default'] = $shouldBeDefault;

            MikrotikRouter::query()->create($attributes);
        });

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => __('MikroTik router added.'),
        ]);

        return to_route('settings.edit', ['tab' => SettingsTab::MikrotikConfig->value]);
    }

    /**
     * Update an existing MikroTik router configuration.
     */
    public function update(
        SaveMikrotikRouterRequest $request,
        MikrotikRouter $mikrotikRouter,
    ): RedirectResponse {
        $attributes = $request->routerAttributes();

        $connectionChanged = $mikrotikRouter->host !== $attributes['host']
            || $mikrotikRouter->port !== $attributes['port']
            || $mikrotikRouter->protocol->value !== $attributes['protocol']
            || $mikrotikRouter->username !== $attributes['username']
            || array_key_exists('password', $attributes);

        if ($connectionChanged) {
            $attributes['last_status'] = 'untested';
            $attributes['last_error'] = null;
        }

        DB::transaction(function () use ($mikrotikRouter, $attributes): void {
            if ((bool) $attributes['is_default']) {
                MikrotikRouter::query()
                    ->whereKeyNot($mikrotikRouter->id)
                    ->where('is_default', true)
                    ->update(['is_default' => false]);
            }

            $mikrotikRouter->update($attributes);
        });

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => __('MikroTik router updated.'),
        ]);

        return to_route('settings.edit', ['tab' => SettingsTab::MikrotikConfig->value]);
    }

    /**
     * Remove a MikroTik router configuration.
     */
    public function destroy(MikrotikRouter $mikrotikRouter): RedirectResponse
    {
        DB::transaction(function () use ($mikrotikRouter): void {
            $wasDefault = $mikrotikRouter->is_default;

            Setting::query()->where('router_id', $mikrotikRouter->id)->delete();
            $mikrotikRouter->delete();

            if ($wasDefault) {
                $nextDefault = MikrotikRouter::query()
                    ->orderByDesc('is_active')
                    ->orderBy('id')
                    ->first();

                $nextDefault?->update(['is_default' => true]);
            }
        });

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => __('MikroTik router removed.'),
        ]);

        return to_route('settings.edit', ['tab' => SettingsTab::MikrotikConfig->value]);
    }

    /**
     * Test connectivity against a persisted MikroTik router and store the result.
     */
    public function testSaved(
        MikrotikRouter $mikrotikRouter,
        MikrotikClient $client,
    ): RedirectResponse {
        $result = $client->testAndRecordStatus($mikrotikRouter);

        Inertia::flash('toast', [
            'type' => $result['online'] ? 'success' : 'error',
            'message' => $result['message'],
        ]);

        return to_route('settings.edit', ['tab' => SettingsTab::MikrotikConfig->value]);
    }

    /**
     * Test draft router connection parameters before saving.
     */
    public function testDraft(
        TestMikrotikConnectionRequest $request,
        MikrotikClient $client,
    ): JsonResponse {
        /** @var array<string, mixed> $validated */
        $validated = $request->validated();

        $password = isset($validated['password']) && is_string($validated['password'])
            ? $validated['password']
            : '';

        if ($password === '' && isset($validated['router_id'])) {
            $existing = MikrotikRouter::query()->find((int) $validated['router_id']);
            $password = $existing !== null ? $existing->password : '';
        }

        try {
            $metrics = $client->testConnection([
                'host' => trim((string) $validated['host']),
                'protocol' => (string) $validated['protocol'],
                'port' => (int) $validated['port'],
                'username' => trim((string) $validated['username']),
                'password' => $password,
                'verify_ssl' => filter_var($validated['verify_ssl'], FILTER_VALIDATE_BOOLEAN),
                'timeout_seconds' => (int) $validated['timeout_seconds'],
            ]);

            return response()->json([
                'online' => true,
                'message' => sprintf(
                    'Connected to %s (RouterOS %s) in %dms.',
                    $metrics['identity'],
                    $metrics['version'],
                    $metrics['latency_ms'],
                ),
                'identity' => $metrics['identity'],
                'version' => $metrics['version'],
                'board_name' => $metrics['board_name'],
                'uptime' => $metrics['uptime'],
                'latency_ms' => $metrics['latency_ms'],
            ]);
        } catch (MikrotikConnectionException $exception) {
            return response()->json([
                'online' => false,
                'message' => $exception->getMessage(),
            ]);
        }
    }

    /**
     * Fetch live `/ppp/profile` names from a saved MikroTik router for profile picker dropdowns.
     */
    public function profiles(
        MikrotikRouter $mikrotikRouter,
        MikrotikClient $client,
    ): JsonResponse {
        try {
            $rawProfiles = $client->execute($mikrotikRouter, '/ppp/profile/print');

            $profiles = [];

            foreach ($rawProfiles as $row) {
                $name = trim((string) ($row['name'] ?? ''));

                if ($name === '' || in_array($name, ['default', 'default-encryption'], true)) {
                    continue;
                }

                $profiles[] = [
                    'name' => $name,
                    'rate_limit' => isset($row['rate-limit']) ? trim((string) $row['rate-limit']) : '',
                    'remote_address' => isset($row['remote-address']) ? trim((string) $row['remote-address']) : '',
                    'address_list' => isset($row['address-list']) ? trim((string) $row['address-list']) : '',
                ];
            }

            return response()->json([
                'ok' => true,
                'router_name' => $mikrotikRouter->name,
                'profiles' => $profiles,
            ]);
        } catch (MikrotikConnectionException $exception) {
            return response()->json([
                'ok' => false,
                'message' => $exception->getMessage(),
                'profiles' => [],
            ]);
        }
    }
}
