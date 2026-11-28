<?php

use App\Enums\InternetPlanCategory;
use App\Enums\SubscriberStatus;
use App\Enums\SubscriberSyncStatus;
use App\Exceptions\MikrotikConnectionException;
use App\Models\InternetPlan;
use App\Models\MikrotikRouter;
use App\Models\Subscriber;
use App\Models\User;
use App\Services\Mikrotik\MikrotikClient;
use Mockery\MockInterface;

test('updating a plan speed updates /ppp/profile quietly by default and kicks active sessions only when opted in', function () {
    $user = User::factory()->create();
    $router = MikrotikRouter::factory()->create();
    $plan = InternetPlan::factory()->create([
        'mikrotik_router_id' => $router->id,
        'mikrotik_profile_name' => 'fiber-100m',
        'mikrotik_profile_id' => '*p10',
        'download_mbps' => 100,
        'upload_mbps' => 100,
        'rate_limit' => '100M/100M',
    ]);

    Subscriber::factory()->create([
        'mikrotik_router_id' => $router->id,
        'internet_plan_id' => $plan->id,
        'pppoe_username' => 'active.customer',
        'status' => SubscriberStatus::Active,
    ]);

    $this->mock(MikrotikClient::class, function (MockInterface $mock): void {
        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd): bool => $cmd === '/ppp/profile/print')
            ->andReturn([['.id' => '*p10', 'name' => 'fiber-100m']]);

        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd, array $params): bool => $cmd === '/ppp/profile/set'
                && $params['.id'] === '*p10'
                && $params['rate-limit'] === '150M/150M')
            ->andReturn([]);

        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd): bool => $cmd === '/ppp/active/print')
            ->andReturn([['.id' => '*sess1', 'name' => 'active.customer']]);

        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd, array $params): bool => $cmd === '/ppp/active/remove' && $params['.id'] === '*sess1')
            ->andReturn([]);
    });

    $this->actingAs($user)
        ->put(route('internet-plans.update', $plan), [
            'mikrotik_router_id' => $router->id,
            'name' => 'Fiber 150 Mbps',
            'category' => InternetPlanCategory::Residential->value,
            'mikrotik_profile_name' => 'fiber-100m',
            'download_mbps' => 150,
            'upload_mbps' => 150,
            'rate_limit' => '',
            'monthly_price' => 1499,
            'billing_cycle' => 'monthly',
            'is_active' => true,
            'is_public' => true,
            'kick_active_sessions' => true,
        ])
        ->assertRedirect();

    $plan->refresh();

    expect($plan->rate_limit)->toBe('150M/150M')
        ->and($plan->sync_status)->toBe(SubscriberSyncStatus::Synced);
});

test('unreachable router records failed sync on plan and recovers on retry sync', function () {
    $user = User::factory()->create();
    $router = MikrotikRouter::factory()->create();

    $attempt = 0;

    $this->mock(MikrotikClient::class, function (MockInterface $mock) use (&$attempt): void {
        $mock->shouldReceive('execute')
            ->andReturnUsing(function (MikrotikRouter $r, string $command) use (&$attempt): array {
                $attempt++;

                if ($attempt === 1) {
                    throw new MikrotikConnectionException('Router offline.');
                }

                if ($command === '/ppp/profile/add') {
                    return [['ret' => '*p55']];
                }

                return [];
            });
    });

    $this->actingAs($user)
        ->post(route('internet-plans.store'), [
            'mikrotik_router_id' => $router->id,
            'name' => 'Promo 75 Mbps',
            'category' => InternetPlanCategory::Promo->value,
            'mikrotik_profile_name' => 'promo-75m',
            'download_mbps' => 75,
            'upload_mbps' => 75,
            'rate_limit' => '',
            'monthly_price' => 899,
            'billing_cycle' => 'monthly',
            'is_active' => true,
            'is_public' => true,
        ])
        ->assertRedirect();

    $plan = InternetPlan::query()->where('mikrotik_profile_name', 'promo-75m')->firstOrFail();

    expect($plan->sync_status)->toBe(SubscriberSyncStatus::Failed)
        ->and($plan->last_sync_error)->toContain('Router offline.');

    $this->actingAs($user)
        ->post(route('internet-plans.sync', $plan))
        ->assertRedirect();

    $plan->refresh();

    expect($plan->sync_status)->toBe(SubscriberSyncStatus::Synced)
        ->and($plan->last_sync_error)->toBeNull();
});

test('previewing and committing mikrotik /ppp/profile import creates plans cleanly', function () {
    $user = User::factory()->create();
    $router = MikrotikRouter::factory()->create();

    $this->mock(MikrotikClient::class, function (MockInterface $mock): void {
        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd): bool => $cmd === '/ppp/profile/print')
            ->andReturn([
                ['.id' => '*0', 'name' => 'default'],
                ['.id' => '*1', 'name' => 'biz-300mbps', 'rate-limit' => '300M/300M'],
                ['.id' => '*2', 'name' => 'staff-free', 'rate-limit' => '100M/100M'],
            ]);
    });

    $this->actingAs($user)
        ->postJson(route('internet-plans.import.preview'), [
            'mikrotik_router_id' => $router->id,
        ])
        ->assertOk()
        ->assertJsonPath('ok', true)
        ->assertJsonCount(2, 'profiles')
        ->assertJsonPath('profiles.0.category', InternetPlanCategory::Business->value)
        ->assertJsonPath('profiles.1.category', InternetPlanCategory::Complimentary->value);

    $this->actingAs($user)
        ->post(route('internet-plans.import.commit'), [
            'mikrotik_router_id' => $router->id,
            'scope' => 'global',
            'profiles' => [
                [
                    'mikrotik_profile_id' => '*1',
                    'mikrotik_profile_name' => 'biz-300mbps',
                    'name' => 'Business 300 Mbps',
                    'category' => InternetPlanCategory::Business->value,
                    'monthly_price' => 3499,
                    'download_mbps' => 300,
                    'upload_mbps' => 300,
                    'rate_limit' => '300M/300M',
                    'is_public' => true,
                    'import' => true,
                ],
                [
                    'mikrotik_profile_id' => '*2',
                    'mikrotik_profile_name' => 'staff-free',
                    'name' => 'Staff Free',
                    'category' => InternetPlanCategory::Complimentary->value,
                    'monthly_price' => 0,
                    'download_mbps' => 100,
                    'upload_mbps' => 100,
                    'rate_limit' => '100M/100M',
                    'is_public' => false,
                    'import' => true,
                ],
            ],
        ])
        ->assertRedirect(route('internet-plans.index'));

    $biz = InternetPlan::query()->where('mikrotik_profile_name', 'biz-300mbps')->firstOrFail();

    expect($biz->mikrotik_router_id)->toBeNull()
        ->and($biz->category)->toBe(InternetPlanCategory::Business)
        ->and((float) $biz->monthly_price)->toBe(3499.0);
});
