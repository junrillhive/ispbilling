<?php

use App\Enums\InternetPlanCategory;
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

test('guests are redirected to login when visiting internet plans', function () {
    $this->get(route('internet-plans.index'))
        ->assertRedirect(route('login'));
});

test('authenticated users render internet plans catalog with accurate kpis and estimated mrr', function () {
    $user = User::factory()->create();
    $router = MikrotikRouter::factory()->create();

    $plan100 = InternetPlan::factory()->create([
        'mikrotik_router_id' => $router->id,
        'name' => 'Fiber 100 Mbps',
        'monthly_price' => 1299.00,
        'is_active' => true,
        'is_public' => true,
    ]);

    $planFree = InternetPlan::factory()->complimentary()->create([
        'mikrotik_router_id' => null,
        'name' => 'Staff Internal',
        'monthly_price' => 0.00,
        'is_active' => true,
        'is_public' => false,
    ]);

    // Paid active subscriber using plan price (1299)
    Subscriber::factory()->create([
        'mikrotik_router_id' => $router->id,
        'internet_plan_id' => $plan100->id,
        'status' => SubscriberStatus::Active,
        'billing_type' => SubscriberBillingType::Paid,
        'custom_monthly_fee' => null,
    ]);

    // Paid active subscriber with custom override price (1100)
    Subscriber::factory()->create([
        'mikrotik_router_id' => $router->id,
        'internet_plan_id' => $plan100->id,
        'status' => SubscriberStatus::Active,
        'billing_type' => SubscriberBillingType::Paid,
        'custom_monthly_fee' => 1100.00,
    ]);

    // Complimentary employee subscriber (excluded from MRR)
    Subscriber::factory()->complimentary()->create([
        'mikrotik_router_id' => $router->id,
        'internet_plan_id' => $planFree->id,
        'status' => SubscriberStatus::Active,
    ]);

    $this->actingAs($user)
        ->get(route('internet-plans.index'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('internet-plans/index')
            ->where('kpis.active_plans', 2)
            ->where('kpis.public_plans', 1)
            ->where('kpis.assigned_subscribers', 3)
            ->where('kpis.estimated_mrr', 2399)
            ->has('plans', 2)
        );
});

test('creating a router-scoped plan auto-generates rx/tx rate-limit and pushes /ppp/profile to mikrotik', function () {
    $user = User::factory()->create();
    $router = MikrotikRouter::factory()->create();

    $this->mock(MikrotikClient::class, function (MockInterface $mock): void {
        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd, array $params): bool => $cmd === '/ppp/profile/print' && ($params['?name'] ?? null) === 'fiber-100-50')
            ->andReturn([]);

        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd): bool => $cmd === '/ppp/profile/print')
            ->andReturn([]);

        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd, array $params): bool => $cmd === '/ppp/profile/add'
                && $params['name'] === 'fiber-100-50'
                && $params['rate-limit'] === '50M/100M')
            ->andReturn([['ret' => '*p9']]);
    });

    $this->actingAs($user)
        ->post(route('internet-plans.store'), [
            'mikrotik_router_id' => $router->id,
            'name' => 'Fiber 100/50',
            'category' => InternetPlanCategory::Residential->value,
            'mikrotik_profile_name' => 'fiber-100-50',
            'download_mbps' => 100,
            'upload_mbps' => 50,
            'rate_limit' => '',
            'monthly_price' => 1499,
            'billing_cycle' => 'monthly',
            'is_active' => true,
            'is_public' => true,
        ])
        ->assertRedirect();

    $plan = InternetPlan::query()->where('mikrotik_profile_name', 'fiber-100-50')->firstOrFail();

    expect($plan->rate_limit)->toBe('50M/100M')
        ->and($plan->mikrotik_profile_id)->toBe('*p9')
        ->and($plan->sync_status)->toBe(SubscriberSyncStatus::Synced);
});

test('creating a global plan syncs /ppp/profile across all active routers and skips inactive routers', function () {
    $user = User::factory()->create();
    MikrotikRouter::factory()->create(['name' => 'POP A', 'is_active' => true]);
    MikrotikRouter::factory()->create(['name' => 'POP B', 'is_active' => true]);
    MikrotikRouter::factory()->create(['name' => 'Decommissioned', 'is_active' => false]);

    $pushedRouters = [];

    $this->mock(MikrotikClient::class, function (MockInterface $mock) use (&$pushedRouters): void {
        $mock->shouldReceive('execute')
            ->andReturnUsing(function (MikrotikRouter $router, string $command, array $params = []) use (&$pushedRouters): array {
                if ($command === '/ppp/profile/add') {
                    $pushedRouters[] = $router->name;

                    return [['ret' => '*p1']];
                }

                return [];
            });
    });

    $this->actingAs($user)
        ->post(route('internet-plans.store'), [
            'mikrotik_router_id' => 'global',
            'name' => 'Biz 200 Mbps',
            'category' => InternetPlanCategory::Business->value,
            'mikrotik_profile_name' => 'biz-200mbps',
            'download_mbps' => 200,
            'upload_mbps' => 200,
            'rate_limit' => '',
            'monthly_price' => 2999,
            'billing_cycle' => 'monthly',
            'is_active' => true,
            'is_public' => true,
        ])
        ->assertRedirect();

    expect($pushedRouters)->toBe(['POP A', 'POP B']);
});

test('deleting a plan with assigned subscribers is blocked until a replacement plan is selected', function () {
    $user = User::factory()->create();
    $router = MikrotikRouter::factory()->create();

    $oldPlan = InternetPlan::factory()->create([
        'mikrotik_router_id' => $router->id,
        'name' => 'Legacy 50M',
        'mikrotik_profile_name' => 'legacy-50m',
    ]);
    $newPlan = InternetPlan::factory()->create([
        'mikrotik_router_id' => $router->id,
        'name' => 'Fiber 100M',
        'mikrotik_profile_name' => 'fiber-100m',
    ]);

    $subscriber = Subscriber::factory()->create([
        'mikrotik_router_id' => $router->id,
        'internet_plan_id' => $oldPlan->id,
    ]);

    // Blocked when no replacement plan is provided
    $this->actingAs($user)
        ->delete(route('internet-plans.destroy', $oldPlan), [
            'delete_from_router' => false,
        ])
        ->assertSessionHasErrors('reassign_to_plan_id');

    expect(InternetPlan::query()->whereKey($oldPlan->id)->exists())->toBeTrue();

    // Reassigns subscriber and removes router profile when opted in
    $this->mock(MikrotikClient::class, function (MockInterface $mock): void {
        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd): bool => $cmd === '/ppp/profile/print')
            ->andReturn([['.id' => '*old', 'name' => 'legacy-50m']]);

        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd, array $params): bool => $cmd === '/ppp/profile/remove' && $params['.id'] === '*old')
            ->andReturn([]);
    });

    $this->actingAs($user)
        ->delete(route('internet-plans.destroy', $oldPlan), [
            'reassign_to_plan_id' => $newPlan->id,
            'delete_from_router' => true,
        ])
        ->assertSessionHasNoErrors()
        ->assertRedirect();

    $subscriber->refresh();

    expect(InternetPlan::query()->whereKey($oldPlan->id)->exists())->toBeFalse()
        ->and($subscriber->internet_plan_id)->toBe($newPlan->id)
        ->and($subscriber->sync_status)->toBe(SubscriberSyncStatus::Pending);
});
