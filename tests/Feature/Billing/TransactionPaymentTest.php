<?php

use App\Enums\InvoiceStatus;
use App\Enums\PaymentMethod;
use App\Enums\SettingsTab;
use App\Enums\SubscriberStatus;
use App\Enums\SuspensionMode;
use App\Enums\TransactionStatus;
use App\Models\InternetPlan;
use App\Models\Invoice;
use App\Models\MikrotikRouter;
use App\Models\Subscriber;
use App\Models\Transaction;
use App\Models\User;
use App\Services\Mikrotik\MikrotikClient;
use App\Services\SettingsManager;
use Inertia\Testing\AssertableInertia as Assert;
use Mockery\MockInterface;

test('partial payment does not reconnect suspended subscriber, while full settlement auto-reconnects on MikroTik', function () {
    $user = User::factory()->create();
    $router = MikrotikRouter::factory()->create();
    $plan = InternetPlan::factory()->create([
        'mikrotik_router_id' => $router->id,
        'mikrotik_profile_name' => 'fiber-100mbps',
    ]);

    app(SettingsManager::class)->updateTab(SettingsTab::Subscribers, [
        'auto_reconnect_on_payment' => true,
    ]);

    $subscriber = Subscriber::factory()->create([
        'mikrotik_router_id' => $router->id,
        'internet_plan_id' => $plan->id,
        'status' => SubscriberStatus::Suspended,
        'suspension_mode' => SuspensionMode::DisableSecret,
        'pppoe_username' => 'reconnect.user',
        'mikrotik_secret_id' => '*55',
        'current_balance' => 1500.00,
    ]);

    $invoice = Invoice::factory()->create([
        'subscriber_id' => $subscriber->id,
        'mikrotik_router_id' => $router->id,
        'due_date' => now()->subDays(5)->toDateString(),
        'subtotal' => 1500.00,
        'total_amount' => 1500.00,
        'balance_due' => 1500.00,
        'status' => InvoiceStatus::Overdue,
    ]);

    // 1. Partial payment of 500 should NOT touch MikroTik or reconnect
    $this->mock(MikrotikClient::class, function (MockInterface $mock): void {
        $mock->shouldNotReceive('execute');
    });

    $this->actingAs($user)
        ->post(route('transactions.store'), [
            'subscriber_id' => $subscriber->id,
            'invoice_id' => $invoice->id,
            'amount' => 500,
            'payment_method' => PaymentMethod::Cash->value,
        ])
        ->assertRedirect();

    $invoice->refresh();
    $subscriber->refresh();

    expect((float) $invoice->amount_paid)->toBe(500.00)
        ->and((float) $invoice->balance_due)->toBe(1000.00)
        ->and($invoice->status)->toBe(InvoiceStatus::Overdue)
        ->and($subscriber->status)->toBe(SubscriberStatus::Suspended)
        ->and((float) $subscriber->current_balance)->toBe(1000.00);

    // 2. Final payment of 1200 settles remaining 1000, adds 200 to credit_balance, and reconnects on MikroTik
    $this->mock(MikrotikClient::class, function (MockInterface $mock): void {
        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd): bool => $cmd === '/ppp/secret/print')
            ->andReturn([['.id' => '*55', 'name' => 'reconnect.user']]);

        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd, array $params): bool => $cmd === '/ppp/secret/set'
                && $params['.id'] === '*55'
                && $params['disabled'] === 'no'
                && $params['profile'] === 'fiber-100mbps')
            ->andReturn([]);

        $mock->shouldReceive('execute')
            ->once()
            ->withArgs(fn ($r, string $cmd): bool => $cmd === '/ppp/active/print')
            ->andReturn([]);
    });

    $this->actingAs($user)
        ->post(route('transactions.store'), [
            'subscriber_id' => $subscriber->id,
            'invoice_id' => $invoice->id,
            'amount' => 1200,
            'payment_method' => PaymentMethod::Gcash->value,
            'reference_number' => 'GCASH-998877',
        ])
        ->assertRedirect();

    $invoice->refresh();
    $subscriber->refresh();

    expect($invoice->status)->toBe(InvoiceStatus::Paid)
        ->and((float) $invoice->balance_due)->toBe(0.00)
        ->and($subscriber->status)->toBe(SubscriberStatus::Active)
        ->and((float) $subscriber->current_balance)->toBe(0.00)
        ->and((float) $subscriber->credit_balance)->toBe(200.00);
});

test('voiding a posted transaction restores invoice balance and reverses credited wallet amount', function () {
    $user = User::factory()->create();
    $router = MikrotikRouter::factory()->create();
    $subscriber = Subscriber::factory()->create([
        'mikrotik_router_id' => $router->id,
        'status' => SubscriberStatus::Active,
        'current_balance' => 1000.00,
        'credit_balance' => 0.00,
    ]);

    $invoice = Invoice::factory()->create([
        'subscriber_id' => $subscriber->id,
        'mikrotik_router_id' => $router->id,
        'due_date' => now()->addDays(5)->toDateString(),
        'subtotal' => 1000.00,
        'total_amount' => 1000.00,
        'balance_due' => 1000.00,
        'status' => InvoiceStatus::Unpaid,
    ]);

    $this->actingAs($user)
        ->post(route('transactions.store'), [
            'subscriber_id' => $subscriber->id,
            'invoice_id' => $invoice->id,
            'amount' => 1300,
            'payment_method' => PaymentMethod::Cash->value,
        ])
        ->assertRedirect();

    $transaction = Transaction::query()->where('subscriber_id', $subscriber->id)->firstOrFail();

    expect((float) $transaction->applied_to_invoice_amount)->toBe(1000.00)
        ->and((float) $transaction->credited_to_wallet_amount)->toBe(300.00);

    $this->actingAs($user)
        ->post(route('transactions.void', $transaction), [
            'void_reason' => 'Wrong account posted',
        ])
        ->assertRedirect();

    $transaction->refresh();
    $invoice->refresh();
    $subscriber->refresh();

    expect($transaction->status)->toBe(TransactionStatus::Voided)
        ->and($transaction->void_reason)->toBe('Wrong account posted')
        ->and($invoice->status)->toBe(InvoiceStatus::Unpaid)
        ->and((float) $invoice->balance_due)->toBe(1000.00)
        ->and((float) $subscriber->current_balance)->toBe(1000.00)
        ->and((float) $subscriber->credit_balance)->toBe(0.00);
});

test('printable A4 SOA and Official Receipt pages render cleanly for authenticated users', function () {
    $user = User::factory()->create();
    $router = MikrotikRouter::factory()->create();
    $subscriber = Subscriber::factory()->create([
        'mikrotik_router_id' => $router->id,
    ]);
    $invoice = Invoice::factory()->create([
        'subscriber_id' => $subscriber->id,
        'mikrotik_router_id' => $router->id,
    ]);
    $transaction = Transaction::factory()->create([
        'subscriber_id' => $subscriber->id,
        'invoice_id' => $invoice->id,
        'collected_by_user_id' => $user->id,
    ]);

    $this->actingAs($user)
        ->get(route('billing.print', $invoice))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('billing/print')
            ->where('invoice.invoice_number', $invoice->invoice_number)
            ->has('company')
        );

    $this->actingAs($user)
        ->get(route('transactions.receipt', $transaction))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('transactions/receipt')
            ->where('transaction.receipt_number', $transaction->receipt_number)
            ->has('company')
        );
});
