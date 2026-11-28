<?php

namespace App\Services\Mikrotik;

use App\Enums\MikrotikProtocol;
use App\Exceptions\MikrotikConnectionException;
use App\Models\MikrotikRouter;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Support\Facades\Http;

class MikrotikClient
{
    public function __construct(public RouterOsBinarySocket $socket) {}

    /**
     * Test connectivity and authentication against a saved router or ad-hoc connection parameters,
     * returning discovered RouterOS identity and system resource metrics.
     *
     * @param  MikrotikRouter|array{
     *     host: string,
     *     protocol: MikrotikProtocol|string,
     *     port: int,
     *     username: string,
     *     password: string,
     *     verify_ssl?: bool,
     *     timeout_seconds?: int
     * }  $target
     * @return array{
     *     online: true,
     *     identity: string,
     *     version: string,
     *     board_name: string,
     *     architecture: string|null,
     *     uptime: string,
     *     cpu_load: int|null,
     *     latency_ms: int
     * }
     */
    public function testConnection(MikrotikRouter|array $target): array
    {
        $config = $this->normalizeTarget($target);
        $startedAt = hrtime(true);

        if ($config['protocol']->isRest()) {
            $identityData = $this->restGet($config, 'system/identity');
            $resourceData = $this->restGet($config, 'system/resource');
        } else {
            [$identityRows, $resourceRows] = $this->socket->runBatch(
                host: $config['host'],
                port: $config['port'],
                username: $config['username'],
                password: $config['password'],
                useSsl: $config['protocol']->usesSsl(),
                verifySsl: $config['verify_ssl'],
                timeoutSeconds: $config['timeout_seconds'],
                commands: [
                    ['command' => '/system/identity/print'],
                    ['command' => '/system/resource/print'],
                ],
            );

            $identityData = $identityRows[0] ?? [];
            $resourceData = $resourceRows[0] ?? [];
        }

        $latencyMs = max(1, (int) round((hrtime(true) - $startedAt) / 1_000_000));

        return [
            'online' => true,
            'identity' => (string) ($identityData['name'] ?? 'MikroTik'),
            'version' => (string) ($resourceData['version'] ?? 'Unknown'),
            'board_name' => (string) ($resourceData['board-name'] ?? 'RouterBOARD'),
            'architecture' => isset($resourceData['architecture-name'])
                ? (string) $resourceData['architecture-name']
                : null,
            'uptime' => (string) ($resourceData['uptime'] ?? '0s'),
            'cpu_load' => isset($resourceData['cpu-load']) ? (int) $resourceData['cpu-load'] : null,
            'latency_ms' => $latencyMs,
        ];
    }

    /**
     * Test a persisted router and update its stored health telemetry and status.
     *
     * @return array{
     *     online: bool,
     *     message: string,
     *     identity?: string,
     *     version?: string,
     *     board_name?: string,
     *     uptime?: string,
     *     latency_ms?: int
     * }
     */
    public function testAndRecordStatus(MikrotikRouter $router): array
    {
        try {
            $metrics = $this->testConnection($router);

            $router->update([
                'last_status' => 'online',
                'last_connected_at' => now(),
                'last_error' => null,
                'router_identity' => $metrics['identity'],
                'routeros_version' => $metrics['version'],
                'board_name' => $metrics['board_name'],
                'uptime' => $metrics['uptime'],
            ]);

            return [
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
            ];
        } catch (MikrotikConnectionException $exception) {
            $router->update([
                'last_status' => 'offline',
                'last_error' => $exception->getMessage(),
            ]);

            return [
                'online' => false,
                'message' => $exception->getMessage(),
            ];
        }
    }

    /**
     * Execute an arbitrary RouterOS API command (e.g. `/ppp/secret/print` or `/ppp/secret/add`)
     * over either Binary API (`8728`/`8729`) or RouterOS v7 REST (`80`/`443`).
     *
     * @param  array<string, scalar>  $params
     * @return list<array<string, mixed>>
     */
    public function execute(MikrotikRouter $router, string $command, array $params = []): array
    {
        $config = $this->normalizeTarget($router);

        if ($config['protocol']->isRest()) {
            $restPath = ltrim($command, '/');
            $response = $this->restRequest($config)
                ->post($this->restUrl($config, $restPath), $params);

            if ($response->status() === 401 || $response->status() === 403) {
                throw new MikrotikConnectionException('Authentication rejected by MikroTik REST API.');
            }

            if (! $response->successful()) {
                $detail = $response->json('detail') ?? $response->json('message') ?? ('HTTP '.$response->status());

                throw new MikrotikConnectionException('RouterOS REST error: '.(string) $detail);
            }

            $decoded = $response->json();

            if (! is_array($decoded)) {
                return [];
            }

            return array_is_list($decoded) ? $decoded : [$decoded];
        }

        $normalizedCommand = '/'.ltrim($command, '/');

        [$records] = $this->socket->runBatch(
            host: $config['host'],
            port: $config['port'],
            username: $config['username'],
            password: $config['password'],
            useSsl: $config['protocol']->usesSsl(),
            verifySsl: $config['verify_ssl'],
            timeoutSeconds: $config['timeout_seconds'],
            commands: [
                ['command' => $normalizedCommand, 'params' => $params],
            ],
        );

        return $records;
    }

    /**
     * Normalize either a MikrotikRouter model or raw config array.
     *
     * @param  MikrotikRouter|array{
     *     host: string,
     *     protocol: MikrotikProtocol|string,
     *     port: int,
     *     username: string,
     *     password: string,
     *     verify_ssl?: bool,
     *     timeout_seconds?: int
     * }  $target
     * @return array{
     *     host: string,
     *     protocol: MikrotikProtocol,
     *     port: int,
     *     username: string,
     *     password: string,
     *     verify_ssl: bool,
     *     timeout_seconds: int
     * }
     */
    private function normalizeTarget(MikrotikRouter|array $target): array
    {
        if ($target instanceof MikrotikRouter) {
            $parsed = MikrotikRouter::splitHostAndPort($target->host, $target->port);

            return [
                'host' => $parsed['host'],
                'protocol' => $target->protocol,
                'port' => $parsed['port'] ?? $target->port,
                'username' => $target->username,
                'password' => $target->password,
                'verify_ssl' => $target->verify_ssl,
                'timeout_seconds' => $target->timeout_seconds,
            ];
        }

        $protocol = $target['protocol'] instanceof MikrotikProtocol
            ? $target['protocol']
            : MikrotikProtocol::from((string) $target['protocol']);

        $parsed = MikrotikRouter::splitHostAndPort((string) $target['host'], (int) $target['port']);

        return [
            'host' => $parsed['host'],
            'protocol' => $protocol,
            'port' => $parsed['port'] ?? (int) $target['port'],
            'username' => (string) $target['username'],
            'password' => (string) $target['password'],
            'verify_ssl' => (bool) ($target['verify_ssl'] ?? false),
            'timeout_seconds' => max(1, min(30, (int) ($target['timeout_seconds'] ?? 5))),
        ];
    }

    /**
     * Perform a GET request against a RouterOS v7 REST endpoint.
     *
     * @param  array{
     *     host: string,
     *     protocol: MikrotikProtocol,
     *     port: int,
     *     username: string,
     *     password: string,
     *     verify_ssl: bool,
     *     timeout_seconds: int
     * }  $config
     * @return array<string, mixed>
     */
    private function restGet(array $config, string $path): array
    {
        try {
            $response = $this->restRequest($config)->get($this->restUrl($config, $path));
        } catch (ConnectionException $exception) {
            throw new MikrotikConnectionException(
                sprintf('Could not reach %s:%d via REST (%s).', $config['host'], $config['port'], $exception->getMessage()),
            );
        }

        if ($response->status() === 401 || $response->status() === 403) {
            throw new MikrotikConnectionException('Invalid username or password for MikroTik REST API.');
        }

        if (! $response->successful()) {
            $detail = $response->json('detail') ?? $response->json('message') ?? ('HTTP '.$response->status());

            throw new MikrotikConnectionException('RouterOS REST error: '.(string) $detail);
        }

        $payload = $response->json();

        if (! is_array($payload)) {
            return [];
        }

        if (array_is_list($payload)) {
            return is_array($payload[0] ?? null) ? $payload[0] : [];
        }

        return $payload;
    }

    /**
     * Configure a PendingRequest for RouterOS v7 REST calls.
     *
     * @param  array{
     *     username: string,
     *     password: string,
     *     verify_ssl: bool,
     *     timeout_seconds: int
     * }  $config
     */
    private function restRequest(array $config): PendingRequest
    {
        $request = Http::withBasicAuth($config['username'], $config['password'])
            ->acceptJson()
            ->timeout($config['timeout_seconds'])
            ->connectTimeout($config['timeout_seconds']);

        if (! $config['verify_ssl']) {
            $request = $request->withoutVerifying();
        }

        return $request;
    }

    /**
     * Build the full RouterOS v7 `/rest/...` endpoint URL.
     *
     * @param  array{host: string, protocol: MikrotikProtocol, port: int}  $config
     */
    private function restUrl(array $config, string $path): string
    {
        $scheme = $config['protocol']->usesSsl() ? 'https' : 'http';
        $formattedHost = str_contains($config['host'], ':') && ! str_starts_with($config['host'], '[')
            ? '['.$config['host'].']'
            : $config['host'];

        $isStandardPort = ($scheme === 'https' && $config['port'] === 443)
            || ($scheme === 'http' && $config['port'] === 80);

        $authority = $isStandardPort
            ? $formattedHost
            : sprintf('%s:%d', $formattedHost, $config['port']);

        return sprintf(
            '%s://%s/rest/%s',
            $scheme,
            $authority,
            ltrim($path, '/'),
        );
    }
}
