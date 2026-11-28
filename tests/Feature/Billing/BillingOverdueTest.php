<?php

use App\Enums\InvoiceItemType;
use App\Enums\InvoiceStatus;
use App\Enums\SettingsTab;
use App\Enums\SubscriberStatus;
use App\Enums\SuspensionMode;
use App\Models\InternetPlan;
use App\Models\Invoice;
use App\Models\InvoiceItem;
use App\Models\MikrotikRouter;
use App\Models\Subscriber;
use App\Services\Billing\BillingService;
use App\Services\Mikrotik\MikrotikClient;
use App\Services\SettingsManager;
use Illuminate\Support\Carbon;
use Mockery\MockInterface;

test('overdue enforcement marks past-due SOAs, applies late fee once after grace period, and disables PPPoE secret', function () {
    $router = MikrotikRouter::factory()->create();
    $plan = InternetPlan::factory()->create([
        'mikrotik_router_id' => $router->id,
        'mikrotik_profile_name' => 'fiber-100mbps',
    ]);
    $subscriber = Subscriber::factory()->create([
        'mikrotik_router_id' => $router->id,
        'internet_plan_id' => $plan->id,
        'status' => SubscriberStatus::Active,
        'pppoe_username' => 'late.payer',
        'mikrotik_secret_id' => '*31',
    ]);

    app(SettingsManager::class)->updateTab(SettingsTab::Billing, [
        'grace_period_days' => 3,
        'auto_suspend_overdue' => true,
        'overdue_suspension_mode' => SuspensionMode::DisableSecret->value,
        'overdue_suspended_profile_name' => 'expired',
        'late_fee_type' => 'fixed',
        'late_fee_value' => 100,
        'tax_rate_percent' => 0,
        'tax_inclusive' => false,
    ]);

    $invoice = Invoice::factory()->create([
        'subscriber_id' => $subscriber->id,
        'mikrotik_router_id' => $router->id,
        'issue_date' => '2026-11-01',
        'due_date' => '2026-11-10',
        'subtotal' => 1000.00,
        'total_amount' => 1000.00,
        'balance_due' => 1000.00,
        'status' => InvoiceStatus::Unpaid,
    ]);

    InvoiceItem::query()->create([
        'invoice_id' => $invoice->id,
        'type' => InvoiceItemType::PlanCharge,
        'description' => 'Fiber 100Mbps',
        'quantity' => 1,
        'unit_price' => 1000.00,
        'amount' => 1000.00,
    ]);

    $this->mock(MikrotikClient::class, function (MockInterface $mock): void {
        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd): bool => $cmd === '/ppp/secret/print')
            ->andReturn([['.id' => '*31', 'name' => 'late.payer']]);

        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd, array $params): bool => $cmd === '/ppp/secret/set'
                && $params['.id'] === '*31'
                && $params['disabled'] === 'yes')
            ->andReturn([]);

        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd): bool => $cmd === '/ppp/active/print')
            ->andReturn([['.id' => '*99', 'name' => 'late.payer']]);

        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd, array $params): bool => $cmd === '/ppp/active/remove'
                && $params['.id'] === '*99')
            ->andReturn([]);
    });

    $service = app(BillingService::class);
    $asOf = Carbon::parse('2026-11-15'); // 5 days past due > 3 grace days

    $firstRun = $service->enforceOverdueAccounts($asOf);

    expect($firstRun['marked_overdue_count'])->toBe(1)
        ->and($firstRun['late_fees_applied_count'])->toBe(1)
        ->and($firstRun['suspended_count'])->toBe(1);

    $invoice->refresh();
    $subscriber->refresh();

    expect($invoice->status)->toBe(InvoiceStatus::Overdue)
        ->and((float) $invoice->penalty_amount)->toBe(100.00)
        ->and((float) $invoice->balance_due)->toBe(1100.00)
        ->and($invoice->late_fee_applied_at)->not->toBeNull()
        ->and($subscriber->status)->toBe(SubscriberStatus::Suspended)
        ->and($subscriber->suspension_mode)->toBe(SuspensionMode::DisableSecret)
        ->and((float) $subscriber->current_balance)->toBe(1100.00);

    // Re-running enforcement must NOT apply a duplicate late fee or re-suspend
    $secondRun = $service->enforceOverdueAccounts($asOf);

    expect($secondRun['late_fees_applied_count'])->toBe(0)
        ->and($secondRun['suspended_count'])->toBe(0);
});

test('overdue enforcement with switch_profile mode switches PPP profile and applies percentage late fee', function () {
    $router = MikrotikRouter::factory()->create();
    $plan = InternetPlan::factory()->create([
        'mikrotik_router_id' => $router->id,
        'mikrotik_profile_name' => 'fiber-100mbps',
    ]);
    $subscriber = Subscriber::factory()->create([
        'mikrotik_router_id' => $router->id,
        'internet_plan_id' => $plan->id,
        'status' => SubscriberStatus::Active,
        'pppoe_username' => 'walled.garden',
        'mikrotik_secret_id' => '*42',
    ]);

    app(SettingsManager::class)->updateTab(SettingsTab::Billing, [
        'grace_period_days' => 2,
        'auto_suspend_overdue' => true,
        'overdue_suspension_mode' => SuspensionMode::SwitchProfile->value,
        'overdue_suspended_profile_name' => 'expired-portal',
        'late_fee_type' => 'percentage',
        'late_fee_value' => 5,
        'tax_rate_percent' => 0,
        'tax_inclusive' => false,
    ]);

    $invoice = Invoice::factory()->create([
        'subscriber_id' => $subscriber->id,
        'mikrotik_router_id' => $router->id,
        'issue_date' => '2026-11-01',
        'due_date' => '2026-11-10',
        'subtotal' => 2000.00,
        'total_amount' => 2000.00,
        'balance_due' => 2000.00,
        'status' => InvoiceStatus::Unpaid,
    ]);

    InvoiceItem::query()->create([
        'invoice_id' => $invoice->id,
        'type' => InvoiceItemType::PlanCharge,
        'description' => 'Fiber 100Mbps',
        'quantity' => 1,
        'unit_price' => 2000.00,
        'amount' => 2000.00,
    ]);

    $this->mock(MikrotikClient::class, function (MockInterface $mock): void {
        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd): bool => $cmd === '/ppp/secret/print')
            ->andReturn([['.id' => '*42', 'name' => 'walled.garden']]);

        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd, array $params): bool => $cmd === '/ppp/secret/set'
                && $params['.id'] === '*42'
                && $params['profile'] === 'expired-portal'
                && $params['disabled'] === 'no')
            ->andReturn([]);

        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd): bool => $cmd === '/ppp/active/print')
            ->andReturn([]);
    });

    $result = app(BillingService::class)->enforceOverdueAccounts(Carbon::parse('2026-11-14'));

    $invoice->refresh();
    $subscriber->refresh();

    expect($result['suspended_count'])->toBe(1)
        ->and((float) $invoice->penalty_amount)->toBe(100.00)
        ->and((float) $invoice->balance_due)->toBe(2100.00)
        ->and($subscriber->status)->toBe(SubscriberStatus::Suspended)
        ->and($subscriber->suspension_mode)->toBe(SuspensionMode::SwitchProfile)
        ->and($subscriber->suspended_profile_name)->toBe('expired-portal');
});
