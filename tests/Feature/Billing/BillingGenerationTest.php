<?php

use App\Enums\InvoiceItemType;
use App\Enums\InvoiceStatus;
use App\Enums\SettingsTab;
use App\Enums\SubscriberBillingType;
use App\Enums\SubscriberStatus;
use App\Models\InternetPlan;
use App\Models\Invoice;
use App\Models\MikrotikRouter;
use App\Models\Subscriber;
use App\Models\User;
use App\Services\Billing\BillingService;
use App\Services\SettingsManager;
use Illuminate\Support\Carbon;

test('prepaid recurring generation bills active paid subscribers within window, skips complimentary and suspended, and is idempotent', function () {
    $router = MikrotikRouter::factory()->create();
    $plan = InternetPlan::factory()->create([
        'mikrotik_router_id' => $router->id,
        'name' => 'Fiber 100Mbps',
        'monthly_price' => 1499.00,
    ]);

    app(SettingsManager::class)->updateTab(SettingsTab::Billing, [
        'billing_generation_days_before_due' => 7,
        'invoice_prefix' => 'SOA-',
        'tax_rate_percent' => 0,
        'tax_inclusive' => false,
    ]);

    $activePaid = Subscriber::factory()->create([
        'mikrotik_router_id' => $router->id,
        'internet_plan_id' => $plan->id,
        'status' => SubscriberStatus::Active,
        'billing_type' => SubscriberBillingType::Paid,
        'billing_day' => 15,
    ]);

    $complimentary = Subscriber::factory()->create([
        'mikrotik_router_id' => $router->id,
        'internet_plan_id' => $plan->id,
        'status' => SubscriberStatus::Active,
        'billing_type' => SubscriberBillingType::Complimentary,
        'billing_day' => 15,
    ]);

    $suspended = Subscriber::factory()->create([
        'mikrotik_router_id' => $router->id,
        'internet_plan_id' => $plan->id,
        'status' => SubscriberStatus::Suspended,
        'billing_type' => SubscriberBillingType::Paid,
        'billing_day' => 15,
    ]);

    $outsideWindow = Subscriber::factory()->create([
        'mikrotik_router_id' => $router->id,
        'internet_plan_id' => $plan->id,
        'status' => SubscriberStatus::Active,
        'billing_type' => SubscriberBillingType::Paid,
        'billing_day' => 28,
    ]);

    $asOf = Carbon::parse('2026-11-10');
    $service = app(BillingService::class);

    $firstRun = $service->generateDueStatements($asOf);

    expect($firstRun['generated_count'])->toBe(1)
        ->and($firstRun['auto_paid_by_credit_count'])->toBe(0);

    $invoice = Invoice::query()->where('subscriber_id', $activePaid->id)->firstOrFail();

    expect($invoice->billing_period_start?->toDateString())->toBe('2026-11-15')
        ->and($invoice->billing_period_end?->toDateString())->toBe('2026-12-14')
        ->and($invoice->due_date->toDateString())->toBe('2026-11-15')
        ->and((float) $invoice->total_amount)->toBe(1499.00)
        ->and((float) $invoice->balance_due)->toBe(1499.00)
        ->and($invoice->status)->toBe(InvoiceStatus::Unpaid);

    expect(Invoice::query()->where('subscriber_id', $complimentary->id)->exists())->toBeFalse()
        ->and(Invoice::query()->where('subscriber_id', $suspended->id)->exists())->toBeFalse()
        ->and(Invoice::query()->where('subscriber_id', $outsideWindow->id)->exists())->toBeFalse();

    $activePaid->refresh();
    expect((float) $activePaid->current_balance)->toBe(1499.00);

    // Second run on the same day must be idempotent
    $secondRun = $service->generateDueStatements($asOf);

    expect($secondRun['generated_count'])->toBe(0)
        ->and(Invoice::query()->where('subscriber_id', $activePaid->id)->count())->toBe(1);
});

test('recurring generation computes exclusive and inclusive tax accurately', function () {
    $router = MikrotikRouter::factory()->create();
    $plan = InternetPlan::factory()->create([
        'mikrotik_router_id' => $router->id,
        'monthly_price' => 1000.00,
    ]);

    $subExclusive = Subscriber::factory()->create([
        'mikrotik_router_id' => $router->id,
        'internet_plan_id' => $plan->id,
        'status' => SubscriberStatus::Active,
        'billing_type' => SubscriberBillingType::Paid,
        'billing_day' => 15,
    ]);

    app(SettingsManager::class)->updateTab(SettingsTab::Billing, [
        'billing_generation_days_before_due' => 7,
        'tax_rate_percent' => 12,
        'tax_inclusive' => false,
    ]);

    $service = app(BillingService::class);
    $service->generateDueStatements(Carbon::parse('2026-11-10'));

    $exclusiveInv = Invoice::query()->where('subscriber_id', $subExclusive->id)->firstOrFail();

    expect((float) $exclusiveInv->subtotal)->toBe(1000.00)
        ->and((float) $exclusiveInv->tax_amount)->toBe(120.00)
        ->and((float) $exclusiveInv->total_amount)->toBe(1120.00);

    $subInclusive = Subscriber::factory()->create([
        'mikrotik_router_id' => $router->id,
        'internet_plan_id' => $plan->id,
        'status' => SubscriberStatus::Active,
        'billing_type' => SubscriberBillingType::Paid,
        'billing_day' => 16,
    ]);

    app(SettingsManager::class)->updateTab(SettingsTab::Billing, [
        'billing_generation_days_before_due' => 7,
        'tax_rate_percent' => 12,
        'tax_inclusive' => true,
    ]);

    $service->generateDueStatements(Carbon::parse('2026-11-10'));

    $inclusiveInv = Invoice::query()->where('subscriber_id', $subInclusive->id)->firstOrFail();

    expect((float) $inclusiveInv->subtotal)->toBe(1000.00)
        ->and((float) $inclusiveInv->tax_amount)->toBe(107.14)
        ->and((float) $inclusiveInv->total_amount)->toBe(1000.00);
});

test('advance wallet credit is automatically deducted on generation and marks fully covered SOA as paid', function () {
    $router = MikrotikRouter::factory()->create();
    $plan = InternetPlan::factory()->create([
        'mikrotik_router_id' => $router->id,
        'monthly_price' => 1200.00,
    ]);

    app(SettingsManager::class)->updateTab(SettingsTab::Billing, [
        'billing_generation_days_before_due' => 7,
        'tax_rate_percent' => 0,
        'tax_inclusive' => false,
    ]);

    $subscriber = Subscriber::factory()->create([
        'mikrotik_router_id' => $router->id,
        'internet_plan_id' => $plan->id,
        'status' => SubscriberStatus::Active,
        'billing_type' => SubscriberBillingType::Paid,
        'billing_day' => 15,
        'credit_balance' => 1500.00,
    ]);

    $result = app(BillingService::class)->generateDueStatements(Carbon::parse('2026-11-10'));

    expect($result['generated_count'])->toBe(1)
        ->and($result['auto_paid_by_credit_count'])->toBe(1);

    $invoice = Invoice::query()->where('subscriber_id', $subscriber->id)->firstOrFail();
    $subscriber->refresh();

    expect($invoice->status)->toBe(InvoiceStatus::Paid)
        ->and((float) $invoice->credit_applied_amount)->toBe(1200.00)
        ->and((float) $invoice->balance_due)->toBe(0.00)
        ->and((float) $subscriber->credit_balance)->toBe(300.00)
        ->and((float) $subscriber->current_balance)->toBe(0.00);
});

test('creating manual SOA, adding a rebate line item, and voiding reverses applied wallet credit', function () {
    $user = User::factory()->create();
    $router = MikrotikRouter::factory()->create();
    $subscriber = Subscriber::factory()->create([
        'mikrotik_router_id' => $router->id,
        'credit_balance' => 500.00,
    ]);

    app(SettingsManager::class)->updateTab(SettingsTab::Billing, [
        'tax_rate_percent' => 0,
        'tax_inclusive' => false,
    ]);

    $this->actingAs($user)
        ->post(route('billing.store'), [
            'subscriber_id' => $subscriber->id,
            'issue_date' => '2026-11-26',
            'due_date' => '2026-12-03',
            'apply_available_credit' => true,
            'items' => [
                [
                    'type' => InvoiceItemType::InstallationFee->value,
                    'description' => 'Fiber Installation Fee',
                    'quantity' => 1,
                    'unit_price' => 1500,
                ],
            ],
        ])
        ->assertRedirect();

    $invoice = Invoice::query()->where('subscriber_id', $subscriber->id)->firstOrFail();
    $subscriber->refresh();

    expect((float) $invoice->subtotal)->toBe(1500.00)
        ->and((float) $invoice->credit_applied_amount)->toBe(500.00)
        ->and((float) $invoice->balance_due)->toBe(1000.00)
        ->and((float) $subscriber->credit_balance)->toBe(0.00)
        ->and((float) $subscriber->current_balance)->toBe(1000.00);

    // Add an outage rebate of 200
    $this->actingAs($user)
        ->post(route('billing.items.store', $invoice), [
            'type' => InvoiceItemType::Rebate->value,
            'description' => '2-day outage rebate',
            'quantity' => 1,
            'unit_price' => 200,
        ])
        ->assertRedirect();

    $invoice->refresh();
    $subscriber->refresh();

    expect((float) $invoice->discount_amount)->toBe(200.00)
        ->and((float) $invoice->balance_due)->toBe(800.00)
        ->and((float) $subscriber->current_balance)->toBe(800.00);

    // Voiding reverses the 500 wallet credit back to the subscriber
    $this->actingAs($user)
        ->post(route('billing.void', $invoice), [
            'reason' => 'Duplicate installation charge',
        ])
        ->assertRedirect();

    $invoice->refresh();
    $subscriber->refresh();

    expect($invoice->status)->toBe(InvoiceStatus::Void)
        ->and((float) $invoice->balance_due)->toBe(0.00)
        ->and((float) $subscriber->credit_balance)->toBe(500.00)
        ->and((float) $subscriber->current_balance)->toBe(0.00);
});
