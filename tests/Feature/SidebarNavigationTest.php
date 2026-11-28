<?php

use App\Models\User;
use Inertia\Testing\AssertableInertia as Assert;

dataset('sidebar_module_routes', [
    'payment reminder' => ['payment-reminder.index', 'Payment Reminder'],
    'geo mapping' => ['geo-mapping.index', 'Geo Mapping'],
    'ftth designer' => ['ftth-designer.index', 'FTTH Designer'],
    'accounting' => ['accounting.index', 'Accounting'],
    'inventory' => ['inventory.index', 'Inventory'],
    'requests' => ['requests.index', 'Requests'],
    'support tickets' => ['support-tickets.index', 'Support Tickets'],
    'installation tracker' => ['installation-tracker.index', 'Installation Tracker'],
    'job orders' => ['job-orders.index', 'Job Orders'],
    'network advisory' => ['network-advisory.index', 'Network Advisory'],
    'system logs' => ['system-logs.index', 'System Logs'],
    'ip calculator tool' => ['tools.ip-calculator', 'IP Subnet Calculator'],
    'pon calculator tool' => ['tools.pon-calculator', 'PON Optical Budget Calculator'],
    'bandwidth calculator tool' => ['tools.bandwidth-calculator', 'MikroTik Rate-Limit Calculator'],
    'payment gateways' => ['payment-gateways.index', 'Payment Gateways'],
]);

test('guests are redirected to login when visiting sidebar module routes', function (string $routeName) {
    $this->get(route($routeName))
        ->assertRedirect(route('login'));
})->with('sidebar_module_routes');

test('authenticated users render all sidebar module pages with shared navigation settings', function (string $routeName, string $expectedTitle) {
    $user = User::factory()->create();

    $this->actingAs($user)
        ->get(route($routeName))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('modules/placeholder')
            ->where('title', $expectedTitle)
            ->has('systemSettings.navigation')
        );
})->with('sidebar_module_routes');

test('mikrotik config, sms gateway, user management, and roles permissions are moved into settings', function () {
    $user = User::factory()->create();

    foreach (['/mikrotik-config', '/sms-gateway', '/user-management', '/roles-permissions'] as $removedPath) {
        $this->actingAs($user)->get($removedPath)->assertNotFound();
    }

    foreach (['mikrotik-config', 'sms-gateway', 'user-management', 'roles-permissions'] as $tab) {
        $this->actingAs($user)
            ->get(route('settings.edit', ['tab' => $tab]))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('settings/index')
                ->where('activeTab', $tab)
                ->has('tabs', 14)
                ->has("settings.{$tab}")
            );
    }
});

test('authenticated users access the internet plans module from the sidebar link', function () {
    $user = User::factory()->create();

    $this->actingAs($user)
        ->get(route('internet-plans.index'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('internet-plans/index')
            ->has('systemSettings.navigation')
        );
});

test('authenticated users access the subscribers module from the sidebar link', function () {
    $user = User::factory()->create();

    $this->actingAs($user)
        ->get(route('subscribers.index'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('subscribers/index')
            ->has('systemSettings.navigation')
        );
});

test('authenticated users access the billing and transactions modules from sidebar links', function () {
    $user = User::factory()->create();

    $this->actingAs($user)
        ->get(route('billing.index'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('billing/index')
            ->has('systemSettings.navigation')
        );

    $this->actingAs($user)
        ->get(route('transactions.index'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('transactions/index')
            ->has('systemSettings.navigation')
        );
});

test('authenticated users access mikrotik config as a tab inside system settings', function () {
    $user = User::factory()->create();

    $this->actingAs($user)
        ->get(route('settings.edit', ['tab' => 'mikrotik-config']))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('settings/index')
            ->where('activeTab', 'mikrotik-config')
            ->has('tabs', 14)
            ->where('tabs.1.slug', 'mikrotik-config')
            ->where('tabs.1.label', 'MikroTik Config')
            ->has('settings.mikrotik-config')
        );
});
