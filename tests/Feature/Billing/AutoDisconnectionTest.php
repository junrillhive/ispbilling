<?php

use App\Enums\InvoiceStatus;
use App\Enums\PaymentMethod;
use App\Enums\SettingsTab;
use App\Enums\SubscriberStatus;
use App\Enums\SuspensionMode;
use App\Models\DisconnectionLog;
use App\Models\InternetPlan;
use App\Models\Invoice;
use App\Models\MikrotikRouter;
use App\Models\Subscriber;
use App\Models\User;
use App\Services\Billing\BillingService;
use App\Services\Billing\PaymentService;
use App\Services\InternetPlans\MikrotikPlanSyncService;
use App\Services\Mikrotik\MikrotikClient;
use App\Services\SettingsManager;
use App\Services\Subscribers\MikrotikPppoeService;
use Illuminate\Support\Carbon;
use Mockery\MockInterface;

test('PaymentDisconnection clears static remote-address on MikroTik during cut-off and restores it on payment reconnection', function () {
    $router = MikrotikRouter::factory()->create([
        'disconnection_profile_name' => null,
    ]);
    $plan = InternetPlan::factory()->create([
        'mikrotik_router_id' => $router->id,
        'mikrotik_profile_name' => 'fiber-100mbps',
    ]);

    app(SettingsManager::class)->updateTab(SettingsTab::Billing, [
        'grace_period_days' => 2,
        'auto_suspend_overdue' => true,
        'overdue_suspension_mode' => SuspensionMode::SwitchProfile->value,
        'overdue_suspended_profile_name' => 'PaymentDisconnection',
        'late_fee_type' => 'none',
        'late_fee_value' => 0,
    ]);

    app(SettingsManager::class)->updateTab(SettingsTab::Subscribers, [
        'auto_reconnect_on_payment' => true,
    ]);

    $subscriber = Subscriber::factory()->create([
        'mikrotik_router_id' => $router->id,
        'internet_plan_id' => $plan->id,
        'status' => SubscriberStatus::Active,
        'pppoe_username' => 'static.client',
        'mikrotik_secret_id' => '*88',
        'static_remote_address' => '10.20.30.40',
    ]);

    $invoice = Invoice::factory()->create([
        'subscriber_id' => $subscriber->id,
        'mikrotik_router_id' => $router->id,
        'due_date' => '2026-11-10',
        'subtotal' => 1499.00,
        'total_amount' => 1499.00,
        'balance_due' => 1499.00,
        'status' => InvoiceStatus::Unpaid,
    ]);

    // 1. Cut-off switches to PaymentDisconnection, omits remote-address, unsets remote-address, and kicks active session
    $this->mock(MikrotikClient::class, function (MockInterface $mock): void {
        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd): bool => $cmd === '/ppp/secret/print')
            ->andReturn([['.id' => '*88', 'name' => 'static.client']]);

        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd, array $params): bool => $cmd === '/ppp/secret/set'
                && $params['.id'] === '*88'
                && $params['profile'] === 'PaymentDisconnection'
                && $params['disabled'] === 'no'
                && ! array_key_exists('remote-address', $params))
            ->andReturn([]);

        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd, array $params): bool => $cmd === '/ppp/secret/unset'
                && $params['.id'] === '*88'
                && $params['value-name'] === 'remote-address')
            ->andReturn([]);

        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd): bool => $cmd === '/ppp/active/print')
            ->andReturn([['.id' => '*501', 'name' => 'static.client']]);

        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd, array $params): bool => $cmd === '/ppp/active/remove'
                && $params['.id'] === '*501')
            ->andReturn([]);
    });

    $result = app(BillingService::class)->enforceOverdueAccounts(Carbon::parse('2026-11-15'));

    $subscriber->refresh();

    expect($result['suspended_count'])->toBe(1)
        ->and($subscriber->status)->toBe(SubscriberStatus::Suspended)
        ->and($subscriber->suspended_profile_name)->toBe('PaymentDisconnection')
        ->and($subscriber->static_remote_address)->toBe('10.20.30.40');

    expect(DisconnectionLog::query()->where('subscriber_id', $subscriber->id)->where('action', 'disconnected_overdue')->exists())
        ->toBeTrue();

    // 2. Payment restores plan profile AND static remote-address, and logs auto-reconnection
    $this->mock(MikrotikClient::class, function (MockInterface $mock): void {
        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd): bool => $cmd === '/ppp/secret/print')
            ->andReturn([['.id' => '*88', 'name' => 'static.client']]);

        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd, array $params): bool => $cmd === '/ppp/secret/set'
                && $params['.id'] === '*88'
                && $params['profile'] === 'fiber-100mbps'
                && $params['disabled'] === 'no'
                && $params['remote-address'] === '10.20.30.40')
            ->andReturn([]);

        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd): bool => $cmd === '/ppp/active/print')
            ->andReturn([]);
    });

    $paymentResult = app(PaymentService::class)->recordPayment(
        subscriber: $subscriber,
        amount: 1499.00,
        paymentMethod: PaymentMethod::Cash,
        invoice: $invoice->fresh(),
    );

    $subscriber->refresh();

    expect($paymentResult['auto_reconnected'])->toBeTrue()
        ->and($subscriber->status)->toBe(SubscriberStatus::Active)
        ->and(DisconnectionLog::query()->where('subscriber_id', $subscriber->id)->where('action', 'reconnected_payment')->exists())
        ->toBeTrue();
});

test('VIP exempt, active Promise-to-Pay, and manually excluded subscribers are skipped, while router profile overrides take precedence', function () {
    $user = User::factory()->create();
    $router = MikrotikRouter::factory()->create([
        'disconnection_profile_name' => 'Tower2Disconnect',
    ]);
    $plan = InternetPlan::factory()->create([
        'mikrotik_router_id' => $router->id,
        'mikrotik_profile_name' => 'fiber-50mbps',
    ]);

    app(SettingsManager::class)->updateTab(SettingsTab::Billing, [
        'grace_period_days' => 2,
        'auto_suspend_overdue' => true,
        'overdue_suspension_mode' => SuspensionMode::SwitchProfile->value,
        'overdue_suspended_profile_name' => 'PaymentDisconnection',
        'late_fee_type' => 'none',
        'late_fee_value' => 0,
    ]);

    $readySub = Subscriber::factory()->create([
        'mikrotik_router_id' => $router->id,
        'internet_plan_id' => $plan->id,
        'status' => SubscriberStatus::Active,
        'pppoe_username' => 'cut.me',
        'mikrotik_secret_id' => '*11',
    ]);

    $vipSub = Subscriber::factory()->create([
        'mikrotik_router_id' => $router->id,
        'internet_plan_id' => $plan->id,
        'status' => SubscriberStatus::Active,
        'exempt_from_auto_disconnection' => true,
    ]);

    $ptpSub = Subscriber::factory()->create([
        'mikrotik_router_id' => $router->id,
        'internet_plan_id' => $plan->id,
        'status' => SubscriberStatus::Active,
        'promise_to_pay_until' => '2026-11-20',
        'promise_to_pay_note' => 'Will pay Friday',
    ]);

    $excludedSub = Subscriber::factory()->create([
        'mikrotik_router_id' => $router->id,
        'internet_plan_id' => $plan->id,
        'status' => SubscriberStatus::Active,
    ]);

    foreach ([$readySub, $vipSub, $ptpSub, $excludedSub] as $sub) {
        Invoice::factory()->create([
            'subscriber_id' => $sub->id,
            'mikrotik_router_id' => $router->id,
            'due_date' => '2026-11-10',
            'subtotal' => 1000.00,
            'total_amount' => 1000.00,
            'balance_due' => 1000.00,
            'status' => InvoiceStatus::Overdue,
        ]);
    }

    // Queue preview categorizes all 4 accounts properly
    $preview = app(BillingService::class)->previewOverdueDisconnectionQueue(Carbon::parse('2026-11-15'));

    expect($preview['summary']['ready_count'])->toBe(2)
        ->and($preview['summary']['held_count'])->toBe(1)
        ->and($preview['summary']['exempt_count'])->toBe(1);

    // Only $readySub should hit MikroTik with router override "Tower2Disconnect"
    $this->mock(MikrotikClient::class, function (MockInterface $mock): void {
        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd): bool => $cmd === '/ppp/secret/print')
            ->andReturn([['.id' => '*11', 'name' => 'cut.me']]);

        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd, array $params): bool => $cmd === '/ppp/secret/set'
                && $params['.id'] === '*11'
                && $params['profile'] === 'Tower2Disconnect'
                && $params['disabled'] === 'no')
            ->andReturn([]);

        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd): bool => $cmd === '/ppp/active/print')
            ->andReturn([]);
    });

    $run = app(BillingService::class)->enforceOverdueAccounts(
        asOfDate: Carbon::parse('2026-11-15'),
        excludeSubscriberIds: [$excludedSub->id],
        actor: $user,
        triggerSource: 'manual',
    );

    expect($run['suspended_count'])->toBe(1)
        ->and($run['skipped_exempt_or_held_count'])->toBe(3)
        ->and($readySub->fresh()?->status)->toBe(SubscriberStatus::Suspended)
        ->and($readySub->fresh()?->suspended_profile_name)->toBe('Tower2Disconnect')
        ->and($vipSub->fresh()?->status)->toBe(SubscriberStatus::Active)
        ->and($ptpSub->fresh()?->status)->toBe(SubscriberStatus::Active)
        ->and($excludedSub->fresh()?->status)->toBe(SubscriberStatus::Active);
});

test('PaymentDisconnection profile is automatically excluded from MikroTik Internet Plan imports and discoverable via router profiles API', function () {
    $user = User::factory()->create();
    $router = MikrotikRouter::factory()->create();

    app(SettingsManager::class)->updateTab(SettingsTab::Billing, [
        'overdue_suspended_profile_name' => 'PaymentDisconnection',
    ]);

    $this->mock(MikrotikClient::class, function (MockInterface $mock): void {
        $mock->shouldReceive('execute')
            ->withArgs(fn ($r, string $cmd): bool => $cmd === '/ppp/profile/print')
            ->andReturn([
                ['name' => 'default'],
                ['name' => 'fiber-100mbps', 'rate-limit' => '100M/100M'],
                ['name' => 'PaymentDisconnection', 'remote-address' => 'pool-disconnected'],
            ]);

        $mock->shouldReceive('execute')
            ->withArgs(fn ($r, string $cmd): bool => $cmd === '/ppp/secret/print')
            ->andReturn([]);
    });

    $preview = app(MikrotikPppoeService::class)->fetchImportPreview($router);
    $profileNames = array_column($preview['profiles'], 'mikrotik_profile_name');

    expect($profileNames)->toContain('fiber-100mbps')
        ->and($profileNames)->not->toContain('PaymentDisconnection');

    $planPreview = app(MikrotikPlanSyncService::class)->fetchProfilesPreview($router);
    $planProfileNames = array_column($planPreview, 'mikrotik_profile_name');

    expect($planProfileNames)->toContain('fiber-100mbps')
        ->and($planProfileNames)->not->toContain('PaymentDisconnection');

    // Router profile discovery endpoint returns PaymentDisconnection so Settings can pick it
    $this->actingAs($user)
        ->getJson(route('settings.mikrotik.routers.profiles', $router))
        ->assertOk()
        ->assertJsonPath('ok', true)
        ->assertJsonFragment(['name' => 'PaymentDisconnection']);
});

test('staff can update subscriber disconnection controls and fetch billing disconnection queue JSON', function () {
    $user = User::factory()->create();
    $router = MikrotikRouter::factory()->create();
    $subscriber = Subscriber::factory()->create([
        'mikrotik_router_id' => $router->id,
    ]);

    $this->actingAs($user)
        ->post(route('subscribers.disconnection-controls', $subscriber), [
            'exempt_from_auto_disconnection' => true,
            'promise_to_pay_until' => '2026-12-05',
            'promise_to_pay_note' => 'LGU check processing',
        ])
        ->assertRedirect();

    $subscriber->refresh();

    expect($subscriber->exempt_from_auto_disconnection)->toBeTrue()
        ->and($subscriber->promise_to_pay_until?->format('Y-m-d'))->toBe('2026-12-05')
        ->and($subscriber->promise_to_pay_note)->toBe('LGU check processing');

    $this->actingAs($user)
        ->getJson(route('billing.disconnection-queue'))
        ->assertOk()
        ->assertJsonStructure([
            'config',
            'summary' => ['ready_count', 'held_count', 'exempt_count'],
            'items',
            'logs',
        ]);
});
