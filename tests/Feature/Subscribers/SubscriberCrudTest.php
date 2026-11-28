<?php

use App\Enums\SubscriberBillingType;
use App\Enums\SubscriberStatus;
use App\Enums\SubscriberSyncStatus;
use App\Models\InternetPlan;
use App\Models\MikrotikRouter;
use App\Models\Subscriber;
use App\Models\User;
use App\Services\Mikrotik\MikrotikClient;
use Inertia\Testing\AssertableInertia as Assert;
use Mockery\MockInterface;

test('guests are redirected to login when visiting subscribers routes', function () {
    $subscriber = Subscriber::factory()->create();

    $this->get(route('subscribers.index'))->assertRedirect(route('login'));
    $this->get(route('subscribers.show', $subscriber))->assertRedirect(route('login'));
});

test('authenticated users render the subscribers directory with counts and deferred live sessions', function () {
    $user = User::factory()->create();
    $router = MikrotikRouter::factory()->online()->create();
    $plan = InternetPlan::factory()->create(['mikrotik_router_id' => $router->id]);

    $activeSub = Subscriber::factory()->create([
        'mikrotik_router_id' => $router->id,
        'internet_plan_id' => $plan->id,
        'pppoe_username' => 'juan.active',
        'status' => SubscriberStatus::Active,
    ]);

    Subscriber::factory()->pendingOnboarding()->create([
        'mikrotik_router_id' => $router->id,
        'pppoe_username' => 'pedro.waiting',
    ]);

    Subscriber::factory()->complimentary()->create([
        'mikrotik_router_id' => $router->id,
        'internet_plan_id' => $plan->id,
        'pppoe_username' => 'staff.maria',
    ]);

    $this->mock(MikrotikClient::class, function (MockInterface $mock): void {
        $mock->shouldReceive('execute')
            ->withArgs(fn ($r, string $command): bool => $command === '/ppp/active/print')
            ->andReturn([
                [
                    '.id' => '*a1',
                    'name' => 'juan.active',
                    'address' => '100.64.10.15',
                    'caller-id' => 'AA:BB:CC:11:22:33',
                    'uptime' => '3d12h5m',
                ],
            ]);
    });

    $this->actingAs($user)
        ->get(route('subscribers.index'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('subscribers/index')
            ->where('counts.total', 3)
            ->where('counts.active', 2)
            ->where('counts.waiting_list', 1)
            ->where('counts.complimentary', 1)
            ->loadDeferredProps(fn (Assert $reload) => $reload
                ->where('liveSessions.online_count', 1)
                ->where(
                    'liveSessions.sessions',
                    fn ($sessions): bool => ($sessions["{$router->id}:{$activeSub->pppoe_username}"]['address'] ?? null) === '100.64.10.15'
                )
            )
        );
});

test('creating a paid subscriber generates an account number, derives billing day, and provisions pppoe secret', function () {
    $user = User::factory()->create();
    $router = MikrotikRouter::factory()->create();
    $plan = InternetPlan::factory()->create([
        'mikrotik_router_id' => $router->id,
        'mikrotik_profile_name' => 'fiber-100mbps',
        'monthly_price' => 1299.00,
    ]);

    $this->mock(MikrotikClient::class, function (MockInterface $mock): void {
        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd, array $params): bool => $cmd === '/ppp/secret/print' && ($params['?name'] ?? null) === 'juan.pppoe')
            ->andReturn([]);

        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd): bool => $cmd === '/ppp/secret/print')
            ->andReturn([]);

        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd, array $params): bool => $cmd === '/ppp/secret/add'
                && $params['name'] === 'juan.pppoe'
                && $params['password'] === 'secret-pass-99'
                && $params['profile'] === 'fiber-100mbps'
                && $params['service'] === 'pppoe'
                && $params['disabled'] === 'no')
            ->andReturn([['ret' => '*19']]);
    });

    $this->actingAs($user)
        ->post(route('subscribers.store'), [
            'mikrotik_router_id' => $router->id,
            'internet_plan_id' => $plan->id,
            'status' => SubscriberStatus::Active->value,
            'billing_type' => SubscriberBillingType::Paid->value,
            'pppoe_username' => 'juan.pppoe',
            'pppoe_password' => 'secret-pass-99',
            'full_name' => 'Juan Dela Cruz',
            'phone' => '09171234567',
            'street_purok' => 'Purok 2',
            'barangay' => 'Poblacion',
            'city_municipality' => 'San Carlos',
            'installation_date' => '2026-11-18',
            'billing_day' => '',
        ])
        ->assertRedirect();

    $subscriber = Subscriber::query()->where('pppoe_username', 'juan.pppoe')->firstOrFail();

    expect($subscriber->account_number)->toBe('SUB-00001')
        ->and($subscriber->billing_day)->toBe(18)
        ->and($subscriber->sync_status)->toBe(SubscriberSyncStatus::Synced)
        ->and($subscriber->mikrotik_secret_id)->toBe('*19')
        ->and($subscriber->effectiveMonthlyFee())->toBe(1299.0);
});

test('onboarding a waiting list subscriber as free employee relaxes phone and billing day requirements', function () {
    $user = User::factory()->create();
    $router = MikrotikRouter::factory()->create();
    $plan = InternetPlan::factory()->create([
        'mikrotik_router_id' => $router->id,
        'mikrotik_profile_name' => 'staff-200mbps',
        'monthly_price' => 1799.00,
    ]);

    $waiting = Subscriber::factory()->pendingOnboarding()->create([
        'mikrotik_router_id' => $router->id,
        'internet_plan_id' => null,
        'pppoe_username' => 'emp.tech01',
        'pppoe_password' => 'existing-pass',
        'mikrotik_secret_id' => '*44',
    ]);

    $this->mock(MikrotikClient::class, function (MockInterface $mock): void {
        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd): bool => $cmd === '/ppp/secret/print')
            ->andReturn([['.id' => '*44', 'name' => 'emp.tech01']]);

        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd, array $params): bool => $cmd === '/ppp/secret/set'
                && $params['.id'] === '*44'
                && $params['profile'] === 'staff-200mbps')
            ->andReturn([]);

        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd): bool => $cmd === '/ppp/active/print')
            ->andReturn([]);
    });

    $this->actingAs($user)
        ->put(route('subscribers.update', $waiting), [
            'mikrotik_router_id' => $router->id,
            'internet_plan_id' => $plan->id,
            'status' => SubscriberStatus::Active->value,
            'billing_type' => SubscriberBillingType::Complimentary->value,
            'pppoe_username' => 'emp.tech01',
            'pppoe_password' => '',
            'full_name' => 'Pedro Technician',
            'phone' => '',
            'billing_day' => '',
        ])
        ->assertSessionHasNoErrors()
        ->assertRedirect();

    $waiting->refresh();

    expect($waiting->status)->toBe(SubscriberStatus::Active)
        ->and($waiting->billing_type)->toBe(SubscriberBillingType::Complimentary)
        ->and($waiting->onboarded_at)->not->toBeNull()
        ->and($waiting->effectiveMonthlyFee())->toBe(0.0);
});

test('deleting a subscriber keeps router secret by default and removes it only when delete_from_router is true', function () {
    $user = User::factory()->create();
    $router = MikrotikRouter::factory()->create();
    $subKeep = Subscriber::factory()->create([
        'mikrotik_router_id' => $router->id,
        'pppoe_username' => 'keep.secret',
        'mikrotik_secret_id' => '*10',
    ]);
    $subRemove = Subscriber::factory()->create([
        'mikrotik_router_id' => $router->id,
        'pppoe_username' => 'remove.secret',
        'mikrotik_secret_id' => '*11',
    ]);

    $this->mock(MikrotikClient::class, function (MockInterface $mock): void {
        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd, array $params): bool => $cmd === '/ppp/secret/print' && ($params['?name'] ?? null) === 'remove.secret')
            ->andReturn([['.id' => '*11', 'name' => 'remove.secret']]);

        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd, array $params): bool => $cmd === '/ppp/secret/remove' && $params['.id'] === '*11')
            ->andReturn([]);

        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd): bool => $cmd === '/ppp/active/print')
            ->andReturn([]);
    });

    $this->actingAs($user)
        ->delete(route('subscribers.destroy', $subKeep), ['delete_from_router' => false])
        ->assertRedirect(route('subscribers.index'));

    $this->actingAs($user)
        ->delete(route('subscribers.destroy', $subRemove), ['delete_from_router' => true])
        ->assertRedirect(route('subscribers.index'));

    $this->assertSoftDeleted('subscribers', ['id' => $subKeep->id]);
    $this->assertSoftDeleted('subscribers', ['id' => $subRemove->id]);
});
