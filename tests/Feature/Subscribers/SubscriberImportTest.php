<?php

use App\Enums\SubscriberBillingType;
use App\Enums\SubscriberStatus;
use App\Models\InternetPlan;
use App\Models\MikrotikRouter;
use App\Models\Subscriber;
use App\Models\User;
use App\Services\Mikrotik\MikrotikClient;
use Mockery\MockInterface;

test('import preview parses routeros ppp profiles, comments, employee hints, and existing records', function () {
    $user = User::factory()->create();
    $router = MikrotikRouter::factory()->create();

    Subscriber::factory()->create([
        'mikrotik_router_id' => $router->id,
        'pppoe_username' => 'existing.customer',
        'status' => SubscriberStatus::Active,
    ]);

    $this->mock(MikrotikClient::class, function (MockInterface $mock): void {
        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd): bool => $cmd === '/ppp/profile/print')
            ->andReturn([
                ['name' => 'default'],
                ['name' => 'plan-100mbps', 'rate-limit' => '100M/100M'],
            ]);

        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd): bool => $cmd === '/ppp/secret/print')
            ->andReturn([
                [
                    '.id' => '*1',
                    'name' => 'existing.customer',
                    'password' => 'p1',
                    'profile' => 'plan-100mbps',
                    'service' => 'pppoe',
                    'comment' => 'Already Active',
                ],
                [
                    '.id' => '*2',
                    'name' => 'new.juan',
                    'password' => 'p2',
                    'profile' => 'plan-100mbps',
                    'service' => 'pppoe',
                    'comment' => 'Juan Dela Cruz | 09171234567',
                ],
                [
                    '.id' => '*3',
                    'name' => 'emp.office',
                    'password' => 'p3',
                    'profile' => 'plan-100mbps',
                    'service' => 'pppoe',
                    'comment' => 'Employee | Pedro Reyes',
                ],
            ]);
    });

    $response = $this->actingAs($user)
        ->postJson(route('subscribers.import.preview'), [
            'mikrotik_router_id' => $router->id,
        ])
        ->assertOk()
        ->assertJsonPath('ok', true)
        ->assertJsonCount(1, 'profiles')
        ->assertJsonPath('profiles.0.download_mbps', 100)
        ->assertJsonCount(3, 'secrets');

    $secrets = collect($response->json('secrets'))->keyBy('pppoe_username');

    expect($secrets['existing.customer']['suggested_action'])->toBe('skip')
        ->and($secrets['new.juan']['suggested_action'])->toBe('waiting_list')
        ->and($secrets['new.juan']['suggested_full_name'])->toBe('Juan Dela Cruz')
        ->and($secrets['new.juan']['suggested_phone'])->toBe('09171234567')
        ->and($secrets['emp.office']['suggested_action'])->toBe('complimentary')
        ->and($secrets['emp.office']['suggested_full_name'])->toBe('Pedro Reyes');
});

test('committing mikrotik import syncs plans and imports waiting list, complimentary, and ignored secrets idempotently', function () {
    $user = User::factory()->create();
    $router = MikrotikRouter::factory()->create();

    $payload = [
        'mikrotik_router_id' => $router->id,
        'profiles' => [
            [
                'mikrotik_profile_name' => 'plan-100mbps',
                'name' => 'Fiber 100 Mbps',
                'monthly_price' => 1299,
                'download_mbps' => 100,
                'upload_mbps' => 100,
                'rate_limit' => '100M/100M',
                'import' => true,
            ],
        ],
        'secrets' => [
            [
                'pppoe_username' => 'cust.waiting',
                'pppoe_password' => 'sec1',
                'profile_name' => 'plan-100mbps',
                'mikrotik_secret_id' => '*10',
                'comment' => 'Ana Santos | 09179998888',
                'full_name' => 'Ana Santos',
                'phone' => '09179998888',
                'action' => 'waiting_list',
            ],
            [
                'pppoe_username' => 'emp.free',
                'pppoe_password' => 'sec2',
                'profile_name' => 'plan-100mbps',
                'mikrotik_secret_id' => '*11',
                'comment' => 'Employee Account',
                'full_name' => 'Mark Tech',
                'phone' => '',
                'action' => 'complimentary',
            ],
            [
                'pppoe_username' => 'bench.test',
                'pppoe_password' => 'sec3',
                'profile_name' => 'default',
                'mikrotik_secret_id' => '*12',
                'comment' => 'Test bench',
                'full_name' => '',
                'phone' => '',
                'action' => 'ignore',
            ],
        ],
    ];

    $this->actingAs($user)
        ->post(route('subscribers.import.commit'), $payload)
        ->assertRedirect(route('subscribers.index', ['tab' => 'waiting_list']));

    // Re-running the same commit payload should not duplicate existing usernames
    $this->actingAs($user)
        ->post(route('subscribers.import.commit'), $payload)
        ->assertRedirect();

    $plan = InternetPlan::query()->where('mikrotik_profile_name', 'plan-100mbps')->firstOrFail();
    $waitingSub = Subscriber::query()->where('pppoe_username', 'cust.waiting')->firstOrFail();
    $freeSub = Subscriber::query()->where('pppoe_username', 'emp.free')->firstOrFail();
    $ignoredSub = Subscriber::query()->where('pppoe_username', 'bench.test')->firstOrFail();

    expect(Subscriber::query()->count())->toBe(3)
        ->and($waitingSub->status)->toBe(SubscriberStatus::PendingOnboarding)
        ->and($waitingSub->billing_type)->toBe(SubscriberBillingType::Paid)
        ->and($waitingSub->internet_plan_id)->toBe($plan->id)
        ->and($freeSub->status)->toBe(SubscriberStatus::PendingOnboarding)
        ->and($freeSub->billing_type)->toBe(SubscriberBillingType::Complimentary)
        ->and($ignoredSub->status)->toBe(SubscriberStatus::Ignored);
});
