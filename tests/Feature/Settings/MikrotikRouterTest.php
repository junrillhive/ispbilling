<?php

use App\Enums\MikrotikProtocol;
use App\Exceptions\MikrotikConnectionException;
use App\Models\MikrotikRouter;
use App\Models\Setting;
use App\Models\User;
use App\Services\Mikrotik\MikrotikClient;
use App\Services\Mikrotik\RouterOsBinarySocket;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Inertia\Testing\AssertableInertia as Assert;

test('guests cannot access mikrotik router endpoints', function () {
    $router = MikrotikRouter::factory()->create();

    $this->post(route('settings.mikrotik.routers.store'), [])->assertRedirect(route('login'));
    $this->patch(route('settings.mikrotik.routers.update', $router), [])->assertRedirect(route('login'));
    $this->delete(route('settings.mikrotik.routers.destroy', $router))->assertRedirect(route('login'));
    $this->post(route('settings.mikrotik.routers.test', $router))->assertRedirect(route('login'));
    $this->post(route('settings.mikrotik.test-draft'), [])->assertRedirect(route('login'));
});

test('mikrotik tab renders routers without exposing raw passwords', function () {
    $user = User::factory()->create();
    $router = MikrotikRouter::factory()->online()->create([
        'name' => 'NOC Core CCR2004',
        'host' => '10.10.0.1',
        'password' => 'top-secret-router-pass',
        'is_default' => true,
    ]);

    $this->actingAs($user)
        ->get(route('settings.edit', ['tab' => 'mikrotik-config']))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('settings/index')
            ->where('activeTab', 'mikrotik-config')
            ->has('mikrotikProtocols', 4)
            ->has('routers', 1)
            ->where('routers.0.id', $router->id)
            ->where('routers.0.name', 'NOC Core CCR2004')
            ->where('routers.0.has_password', true)
            ->missing('routers.0.password'),
        );
});

test('adding, updating, and deleting routers maintains encrypted passwords and default exclusivity', function () {
    $user = User::factory()->create();

    $this->actingAs($user)
        ->post(route('settings.mikrotik.routers.store'), [
            'name' => 'Primary Core',
            'host' => '192.168.88.1',
            'protocol' => 'api',
            'port' => 8728,
            'username' => 'billing-api',
            'password' => 'initial-secret-123',
            'verify_ssl' => false,
            'timeout_seconds' => 5,
            'is_active' => true,
            'is_default' => false,
            'location' => 'Main POP',
            'notes' => 'Primary gateway',
        ])
        ->assertSessionHasNoErrors()
        ->assertRedirect(route('settings.edit', ['tab' => 'mikrotik-config']));

    $first = MikrotikRouter::query()->firstOrFail();

    expect($first->is_default)->toBeTrue();
    expect($first->password)->toBe('initial-secret-123');

    $rawPassword = DB::table('mikrotik_routers')->where('id', $first->id)->value('password');
    expect($rawPassword)->toBeString()->not->toContain('initial-secret-123');

    $this->actingAs($user)
        ->post(route('settings.mikrotik.routers.store'), [
            'name' => 'Secondary Tower Router',
            'host' => '10.20.0.1',
            'protocol' => 'api_ssl',
            'port' => 8729,
            'username' => 'billing-api',
            'password' => 'secondary-secret-456',
            'verify_ssl' => false,
            'timeout_seconds' => 8,
            'is_active' => true,
            'is_default' => true,
            'location' => 'South Tower',
            'notes' => '',
        ])
        ->assertSessionHasNoErrors();

    $second = MikrotikRouter::query()->where('host', '10.20.0.1')->firstOrFail();

    expect($first->fresh()?->is_default)->toBeFalse();
    expect($second->is_default)->toBeTrue();

    $this->actingAs($user)
        ->patch(route('settings.mikrotik.routers.update', $first), [
            'name' => 'Primary Core Updated',
            'host' => '192.168.88.1',
            'protocol' => 'api',
            'port' => 8728,
            'username' => 'billing-api',
            'password' => '',
            'verify_ssl' => false,
            'timeout_seconds' => 10,
            'is_active' => true,
            'is_default' => false,
            'location' => 'Main POP Rack A',
            'notes' => 'Updated notes',
        ])
        ->assertSessionHasNoErrors();

    expect($first->fresh()?->name)->toBe('Primary Core Updated');
    expect($first->fresh()?->password)->toBe('initial-secret-123');

    Setting::factory()->forRouter($second->id)->create([
        'group' => 'general',
        'key' => 'company_name',
        'value' => Setting::encodeValue('South Tower Fiber'),
    ]);

    $this->actingAs($user)
        ->delete(route('settings.mikrotik.routers.destroy', $second))
        ->assertSessionHasNoErrors();

    expect($second->fresh())->toBeNull();
    expect(Setting::query()->where('router_id', $second->id)->count())->toBe(0);
    expect($first->fresh()?->is_default)->toBeTrue();
});

test('mikrotik rest api connection test records router telemetry and handles auth errors', function () {
    $user = User::factory()->create();
    $router = MikrotikRouter::factory()->restHttps()->create([
        'host' => '10.55.0.1',
        'port' => 443,
        'username' => 'billing-api',
        'password' => 'valid-rest-pass',
    ]);

    Http::preventStrayRequests();
    Http::fake([
        'https://10.55.0.1/rest/system/identity' => Http::response([
            'name' => 'Edge-CCR2116',
        ], 200),
        'https://10.55.0.1/rest/system/resource' => Http::response([
            'version' => '7.16.2 (stable)',
            'board-name' => 'CCR2116-12G-4S+',
            'architecture-name' => 'arm64',
            'uptime' => '45d12h3m',
            'cpu-load' => '7',
        ], 200),
        'https://10.55.0.2/rest/*' => Http::response(['message' => 'Unauthorized'], 401),
    ]);

    $this->actingAs($user)
        ->postJson(route('settings.mikrotik.test-draft'), [
            'router_id' => $router->id,
            'host' => '10.55.0.1',
            'protocol' => 'rest_https',
            'port' => 443,
            'username' => 'billing-api',
            'password' => '',
            'verify_ssl' => false,
            'timeout_seconds' => 5,
        ])
        ->assertOk()
        ->assertJson([
            'online' => true,
            'identity' => 'Edge-CCR2116',
            'version' => '7.16.2 (stable)',
            'board_name' => 'CCR2116-12G-4S+',
            'uptime' => '45d12h3m',
        ]);

    $this->actingAs($user)
        ->post(route('settings.mikrotik.routers.test', $router))
        ->assertRedirect(route('settings.edit', ['tab' => 'mikrotik-config']));

    $router->refresh();
    expect($router->last_status)->toBe('online');
    expect($router->router_identity)->toBe('Edge-CCR2116');
    expect($router->routeros_version)->toBe('7.16.2 (stable)');
    expect($router->board_name)->toBe('CCR2116-12G-4S+');
    expect($router->last_connected_at)->not->toBeNull();

    $badRouter = MikrotikRouter::factory()->restHttps()->create([
        'host' => '10.55.0.2',
        'port' => 443,
    ]);

    $this->actingAs($user)
        ->post(route('settings.mikrotik.routers.test', $badRouter))
        ->assertRedirect(route('settings.edit', ['tab' => 'mikrotik-config']));

    $badRouter->refresh();
    expect($badRouter->last_status)->toBe('offline');
    expect($badRouter->last_error)->toContain('Invalid username or password');
});

test('routeros binary protocol encodes multi-byte words, authenticates, and executes commands', function () {
    $shortWord = '=/system/identity/print';
    $mediumWord = str_repeat('a', 300);
    $largeWord = str_repeat('b', 20000);

    $stream = fopen('php://memory', 'r+');
    expect($stream)->not->toBeFalse();

    fwrite($stream, RouterOsBinarySocket::encodeSentence([$shortWord, $mediumWord, $largeWord]));
    rewind($stream);

    $decoded = RouterOsBinarySocket::readSentence($stream);
    fclose($stream);

    expect($decoded)->toBe([$shortWord, $mediumWord, $largeWord]);

    $mockSocket = new class extends RouterOsBinarySocket
    {
        /**
         * @param  list<array{command: string, params?: array<string, scalar>}>  $commands
         * @return list<list<array<string, string>>>
         */
        public function runBatch(
            string $host,
            int $port,
            string $username,
            string $password,
            bool $useSsl,
            bool $verifySsl,
            int $timeoutSeconds,
            array $commands,
        ): array {
            if ($password !== 'binary-pass') {
                throw new MikrotikConnectionException('RouterOS error: invalid user name or password (6)');
            }

            return array_map(
                static fn (array $item): array => match ($item['command']) {
                    '/system/identity/print' => [['name' => 'Binary-RB5009']],
                    '/system/resource/print' => [[
                        'version' => '7.15.3',
                        'board-name' => 'RB5009UG+S+',
                        'uptime' => '9d1h',
                    ]],
                    '/ppp/secret/print' => [[
                        '.id' => '*1',
                        'name' => 'sub00001',
                        'service' => 'pppoe',
                    ]],
                    default => [],
                },
                $commands,
            );
        }
    };

    $client = new MikrotikClient($mockSocket);
    $router = MikrotikRouter::factory()->create([
        'protocol' => MikrotikProtocol::Api,
        'port' => 8728,
        'password' => 'binary-pass',
    ]);

    $telemetry = $client->testConnection($router);
    expect($telemetry['identity'])->toBe('Binary-RB5009');
    expect($telemetry['board_name'])->toBe('RB5009UG+S+');

    $secrets = $client->execute($router, '/ppp/secret/print');
    expect($secrets)->toHaveCount(1);
    expect($secrets[0]['name'])->toBe('sub00001');
});

test('mikrotik router endpoints validate required fields and port bounds', function () {
    $user = User::factory()->create();

    $this->actingAs($user)
        ->post(route('settings.mikrotik.routers.store'), [
            'name' => '',
            'host' => 'invalid host with spaces!',
            'protocol' => 'unknown',
            'port' => 99999,
            'username' => '',
            'password' => '',
            'verify_ssl' => false,
            'timeout_seconds' => 99,
            'is_active' => true,
            'is_default' => false,
        ])
        ->assertSessionHasErrors([
            'name',
            'host',
            'protocol',
            'port',
            'username',
            'password',
            'timeout_seconds',
        ]);
});

test('pasting a host:port combination into host automatically extracts the port', function () {
    $user = User::factory()->create();

    $this->actingAs($user)
        ->post(route('settings.mikrotik.routers.store'), [
            'name' => 'Remote Tunnel Router',
            'host' => 'remoteanyx888.jrandombytes.com:31937',
            'protocol' => 'api',
            'port' => 8728,
            'username' => 'billing',
            'password' => 'tunnel-secret',
            'verify_ssl' => false,
            'timeout_seconds' => 10,
            'is_active' => true,
            'is_default' => true,
            'location' => 'Main',
            'notes' => '',
        ])
        ->assertSessionHasNoErrors()
        ->assertRedirect(route('settings.edit', ['tab' => 'mikrotik-config']));

    $router = MikrotikRouter::query()->firstOrFail();

    expect($router->host)->toBe('remoteanyx888.jrandombytes.com');
    expect($router->port)->toBe(31937);
});
