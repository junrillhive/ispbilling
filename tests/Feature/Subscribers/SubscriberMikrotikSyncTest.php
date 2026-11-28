<?php

use App\Enums\SubscriberStatus;
use App\Enums\SubscriberSyncStatus;
use App\Enums\SuspensionMode;
use App\Exceptions\MikrotikConnectionException;
use App\Models\InternetPlan;
use App\Models\MikrotikRouter;
use App\Models\Subscriber;
use App\Models\User;
use App\Services\Mikrotik\MikrotikClient;
use Mockery\MockInterface;

test('unreachable router saves subscriber locally with failed sync status and recovers on retry sync', function () {
    $user = User::factory()->create();
    $router = MikrotikRouter::factory()->create();
    $plan = InternetPlan::factory()->create([
        'mikrotik_router_id' => $router->id,
        'mikrotik_profile_name' => 'fiber-50mbps',
    ]);

    $callCount = 0;

    $this->mock(MikrotikClient::class, function (MockInterface $mock) use (&$callCount): void {
        $mock->shouldReceive('execute')
            ->andReturnUsing(function (MikrotikRouter $r, string $command) use (&$callCount): array {
                $callCount++;

                if ($callCount === 1) {
                    throw new MikrotikConnectionException('Connection timed out to tower router.');
                }

                if ($command === '/ppp/secret/print') {
                    return [];
                }

                if ($command === '/ppp/secret/add') {
                    return [['ret' => '*77']];
                }

                return [];
            });
    });

    $this->actingAs($user)
        ->post(route('subscribers.store'), [
            'mikrotik_router_id' => $router->id,
            'internet_plan_id' => $plan->id,
            'status' => SubscriberStatus::Active->value,
            'billing_type' => 'paid',
            'pppoe_username' => 'offline.sub',
            'pppoe_password' => 'pass1234',
            'full_name' => 'Maria Clara',
            'phone' => '09181112222',
            'installation_date' => '2026-11-10',
            'billing_day' => 10,
        ])
        ->assertRedirect();

    $subscriber = Subscriber::query()->where('pppoe_username', 'offline.sub')->firstOrFail();

    expect($subscriber->sync_status)->toBe(SubscriberSyncStatus::Failed)
        ->and($subscriber->last_sync_error)->toContain('Connection timed out');

    $this->actingAs($user)
        ->post(route('subscribers.sync', $subscriber))
        ->assertRedirect();

    $subscriber->refresh();

    expect($subscriber->sync_status)->toBe(SubscriberSyncStatus::Synced)
        ->and($subscriber->last_sync_error)->toBeNull()
        ->and($subscriber->mikrotik_secret_id)->toBe('*77');
});

test('suspending with switch_profile changes ppp profile and kicks active session', function () {
    $user = User::factory()->create();
    $router = MikrotikRouter::factory()->create();
    $plan = InternetPlan::factory()->create([
        'mikrotik_router_id' => $router->id,
        'mikrotik_profile_name' => 'fiber-100mbps',
    ]);
    $subscriber = Subscriber::factory()->create([
        'mikrotik_router_id' => $router->id,
        'internet_plan_id' => $plan->id,
        'pppoe_username' => 'overdue.user',
        'mikrotik_secret_id' => '*21',
    ]);

    $this->mock(MikrotikClient::class, function (MockInterface $mock): void {
        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd): bool => $cmd === '/ppp/secret/print')
            ->andReturn([['.id' => '*21', 'name' => 'overdue.user']]);

        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd, array $params): bool => $cmd === '/ppp/secret/set'
                && $params['.id'] === '*21'
                && $params['profile'] === 'expired-walled-garden'
                && $params['disabled'] === 'no')
            ->andReturn([]);

        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd): bool => $cmd === '/ppp/active/print')
            ->andReturn([['.id' => '*99', 'name' => 'overdue.user']]);

        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd, array $params): bool => $cmd === '/ppp/active/remove' && $params['.id'] === '*99')
            ->andReturn([]);
    });

    $this->actingAs($user)
        ->post(route('subscribers.suspend', $subscriber), [
            'suspension_mode' => SuspensionMode::SwitchProfile->value,
            'suspended_profile_name' => 'expired-walled-garden',
            'suspended_reason' => 'Unpaid November SOA',
        ])
        ->assertRedirect();

    $subscriber->refresh();

    expect($subscriber->status)->toBe(SubscriberStatus::Suspended)
        ->and($subscriber->suspension_mode)->toBe(SuspensionMode::SwitchProfile)
        ->and($subscriber->suspended_profile_name)->toBe('expired-walled-garden');
});

test('reconnecting restores the subscriber plan profile and enables secret on mikrotik', function () {
    $user = User::factory()->create();
    $router = MikrotikRouter::factory()->create();
    $plan = InternetPlan::factory()->create([
        'mikrotik_router_id' => $router->id,
        'mikrotik_profile_name' => 'fiber-150mbps',
    ]);
    $subscriber = Subscriber::factory()->suspended()->create([
        'mikrotik_router_id' => $router->id,
        'internet_plan_id' => $plan->id,
        'pppoe_username' => 'paid.again',
        'mikrotik_secret_id' => '*33',
        'suspension_mode' => SuspensionMode::DisableSecret,
    ]);

    $this->mock(MikrotikClient::class, function (MockInterface $mock): void {
        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd): bool => $cmd === '/ppp/secret/print')
            ->andReturn([['.id' => '*33', 'name' => 'paid.again']]);

        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd, array $params): bool => $cmd === '/ppp/secret/set'
                && $params['.id'] === '*33'
                && $params['profile'] === 'fiber-150mbps'
                && $params['disabled'] === 'no')
            ->andReturn([]);

        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd): bool => $cmd === '/ppp/active/print')
            ->andReturn([]);
    });

    $this->actingAs($user)
        ->post(route('subscribers.reconnect', $subscriber))
        ->assertRedirect();

    $subscriber->refresh();

    expect($subscriber->status)->toBe(SubscriberStatus::Active)
        ->and($subscriber->suspended_at)->toBeNull();
});
