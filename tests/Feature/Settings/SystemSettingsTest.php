<?php

use App\Enums\SettingsTab;
use App\Models\Setting;
use App\Models\User;
use App\Services\SettingsManager;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;

test('guests are redirected when accessing system settings', function () {
    $this->get(route('settings.edit'))->assertRedirect(route('login'));

    $this->post(route('settings.update', SettingsTab::General), [
        'company_scope' => 'all',
        'company_name' => 'Acme Fiber',
        'theme_color' => 'blue',
    ])->assertRedirect(route('login'));
});

test('authenticated users can view the general settings page and all settings tabs', function () {
    $user = User::factory()->create();

    $this->actingAs($user)
        ->get('/settings')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('settings/index')
            ->where('activeTab', 'general')
            ->has('tabs', 14)
            ->has('themeColors', 6)
            ->where('settings.general.company_scope', 'all')
            ->where('settings.general.theme_color', 'blue'),
        );

    foreach (SettingsTab::cases() as $tab) {
        $this->actingAs($user)
            ->get(route('settings.edit', ['tab' => $tab->value]))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('settings/index')
                ->where('activeTab', $tab->value),
            );
    }

    $this->actingAs($user)
        ->get('/settings/unknown-tab')
        ->assertNotFound();
});

test('general settings can save company name, theme color, and logo upload and share them globally', function () {
    Storage::fake('public');
    $user = User::factory()->create();

    $logo = UploadedFile::fake()->image('isp-logo.png', 320, 120);

    $this->actingAs($user)
        ->post(route('settings.update', SettingsTab::General), [
            'company_scope' => 'all',
            'company_name' => 'Skyline Fiber Network',
            'company_logo' => $logo,
            'theme_color' => 'purple',
        ])
        ->assertSessionHasNoErrors()
        ->assertRedirect(route('settings.edit'));

    $logoSetting = Setting::query()
        ->where('group', 'general')
        ->where('key', 'company_logo_path')
        ->firstOrFail();

    $storedPath = $logoSetting->decodedValue();
    expect($storedPath)->toBeString()->not->toBeEmpty();
    Storage::disk('public')->assertExists($storedPath);

    $this->actingAs($user)
        ->get(route('dashboard'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->where('name', 'Skyline Fiber Network')
            ->where('systemSettings.companyName', 'Skyline Fiber Network')
            ->where('systemSettings.themeColor', 'purple')
            ->where('systemSettings.companyLogoUrl', '/storage/'.$storedPath),
        );

    $this->actingAs($user)
        ->post(route('settings.update', SettingsTab::General), [
            'company_scope' => 'all',
            'company_name' => 'Skyline Fiber Network',
            'remove_company_logo' => 'true',
            'theme_color' => 'green',
        ])
        ->assertSessionHasNoErrors();

    Storage::disk('public')->assertMissing($storedPath);
    expect(app(SettingsManager::class)->sharedProps()['companyLogoUrl'])->toBeNull();
    expect(app(SettingsManager::class)->sharedProps()['themeColor'])->toBe('green');
});

test('per-router company details are preserved when switching back to all routers', function () {
    $user = User::factory()->create();

    $this->actingAs($user)
        ->post(route('settings.update', SettingsTab::General), [
            'router_id' => 7,
            'company_scope' => 'per_router',
            'company_name' => 'North Tower Router ISP',
            'theme_color' => 'orange',
        ])
        ->assertSessionHasNoErrors()
        ->assertRedirect(route('settings.edit', ['router_id' => 7]));

    $this->actingAs($user)
        ->post(route('settings.update', SettingsTab::General), [
            'company_scope' => 'all',
            'company_name' => 'Unified Tenant ISP',
            'theme_color' => 'blue',
        ])
        ->assertSessionHasNoErrors();

    $manager = app(SettingsManager::class);

    expect($manager->forClient(routerId: null)['general']['company_name'])->toBe('Unified Tenant ISP');
    expect($manager->forClient(routerId: 7)['general']['company_name'])->toBe('North Tower Router ISP');
    expect($manager->forClient(routerId: 7)['general']['company_scope'])->toBe('all');
});

test('sensitive email and geo-mapping credentials are encrypted at rest and never exposed in plain text', function () {
    $user = User::factory()->create();

    $this->actingAs($user)
        ->post(route('settings.update', SettingsTab::Email), [
            'mail_driver' => 'smtp',
            'mail_from_name' => 'Billing Desk',
            'mail_from_address' => 'billing@isp.test',
            'mail_reply_to_address' => 'support@isp.test',
            'smtp_host' => 'smtp.isp.test',
            'smtp_port' => 587,
            'smtp_encryption' => 'tls',
            'smtp_username' => 'mailer-user',
            'smtp_password' => 'super-secret-smtp-pass',
            'send_statement_email' => true,
            'send_payment_receipt_email' => true,
            'send_overdue_reminder_email' => false,
        ])
        ->assertSessionHasNoErrors()
        ->assertRedirect(route('settings.edit', ['tab' => 'email']));

    $passwordRecord = Setting::query()
        ->where('group', 'email')
        ->where('key', 'smtp_password')
        ->firstOrFail();

    expect($passwordRecord->is_encrypted)->toBeTrue();
    expect($passwordRecord->value)->not->toContain('super-secret-smtp-pass');
    expect($passwordRecord->decodedValue())->toBe('super-secret-smtp-pass');

    $clientEmail = app(SettingsManager::class)->forClient()['email'];
    expect($clientEmail['has_smtp_password'])->toBeTrue();
    expect($clientEmail['smtp_password'])->toBe('');

    $this->actingAs($user)
        ->post(route('settings.update', SettingsTab::Email), [
            'mail_driver' => 'smtp',
            'mail_from_name' => 'Updated Billing Desk',
            'mail_from_address' => 'billing@isp.test',
            'mail_reply_to_address' => 'support@isp.test',
            'smtp_host' => 'smtp.isp.test',
            'smtp_port' => 465,
            'smtp_encryption' => 'ssl',
            'smtp_username' => 'mailer-user',
            'smtp_password' => '',
            'send_statement_email' => true,
            'send_payment_receipt_email' => true,
            'send_overdue_reminder_email' => true,
        ])
        ->assertSessionHasNoErrors();

    expect($passwordRecord->fresh()?->decodedValue())->toBe('super-secret-smtp-pass');

    $this->actingAs($user)
        ->post(route('settings.update', SettingsTab::GeoMapping), [
            'map_provider' => 'mapbox',
            'map_api_key' => 'pk.secret_mapbox_token',
            'default_latitude' => 14.6091,
            'default_longitude' => 121.0223,
            'default_zoom' => 15,
            'distance_unit' => 'km',
            'show_nap_boxes' => true,
            'show_fiber_routes' => true,
            'show_subscriber_pins' => false,
        ])
        ->assertSessionHasNoErrors();

    expect(app(SettingsManager::class)->forClient()['geo-mapping']['has_map_api_key'])->toBeTrue();
    expect(app(SettingsManager::class)->forClient()['geo-mapping']['map_api_key'])->toBe('');
});

test('remaining isp operational tabs persist typed configuration values', function () {
    $user = User::factory()->create();

    $payloads = [
        SettingsTab::Navigation->value => [
            'default_landing_page' => 'subscribers',
            'sidebar_default_state' => 'collapsed',
            'enable_quick_search' => false,
            'show_subscribers' => true,
            'show_billing' => true,
            'show_internet_plans' => true,
            'show_geo_mapping' => true,
            'show_installation_tracker' => true,
            'show_requests' => true,
            'show_reports' => false,
        ],
        SettingsTab::Billing->value => [
            'currency_code' => 'PHP',
            'invoice_prefix' => 'INV-',
            'tax_rate_percent' => 12,
            'tax_inclusive' => true,
            'billing_generation_days_before_due' => 10,
            'payment_due_days' => 15,
            'grace_period_days' => 5,
            'auto_suspend_overdue' => true,
            'late_fee_type' => 'fixed',
            'late_fee_value' => 100,
            'statement_footer_notes' => 'Pay via GCash 0917-000-0000.',
        ],
        SettingsTab::Subscribers->value => [
            'account_number_prefix' => 'ACCT-',
            'account_number_padding' => 6,
            'default_connection_type' => 'pppoe',
            'enable_subscriber_portal' => true,
            'require_phone_number' => true,
            'require_gps_coordinates' => true,
            'auto_reconnect_on_payment' => true,
        ],
        SettingsTab::InternetPlans->value => [
            'default_billing_cycle' => 'monthly',
            'speed_unit' => 'mbps',
            'prorate_plan_changes' => true,
            'allow_subscriber_plan_upgrade' => false,
            'enable_burst_limit' => true,
            'enable_data_cap' => true,
            'fup_throttle_percentage' => 25,
        ],
        SettingsTab::InstallationTracker->value => [
            'job_order_prefix' => 'INST-',
            'target_sla_hours' => 24,
            'default_installation_fee' => 2000,
            'allow_weekend_scheduling' => false,
            'require_completion_photos' => true,
            'require_customer_signature' => true,
            'require_optical_power_reading' => true,
            'auto_activate_billing_on_complete' => true,
        ],
        SettingsTab::Requests->value => [
            'ticket_prefix' => 'TKT-',
            'auto_assign_requests' => true,
            'auto_close_resolved_days' => 14,
            'allow_public_plan_application' => true,
            'allow_plan_change_requests' => true,
            'allow_relocation_requests' => false,
            'allow_temporary_disconnection_requests' => true,
            'notify_staff_on_new_request' => true,
        ],
        SettingsTab::SecurityPrivacy->value => [
            'enforce_two_factor_for_staff' => true,
            'session_timeout_minutes' => 60,
            'max_login_attempts' => 4,
            'ip_allowlist' => '203.0.113.0/24',
            'audit_log_retention_days' => 730,
            'mask_subscriber_pii_for_techs' => true,
            'privacy_policy_url' => 'https://isp.test/privacy',
            'data_protection_email' => 'dpo@isp.test',
        ],
    ];

    foreach ($payloads as $tabSlug => $payload) {
        $this->actingAs($user)
            ->post(route('settings.update', ['tab' => $tabSlug]), $payload)
            ->assertSessionHasNoErrors()
            ->assertRedirect(route('settings.edit', ['tab' => $tabSlug]));
    }

    $saved = app(SettingsManager::class)->forClient();

    expect($saved['navigation']['default_landing_page'])->toBe('subscribers');
    expect($saved['navigation']['show_reports'])->toBeFalse();
    expect($saved['billing']['invoice_prefix'])->toBe('INV-');
    expect($saved['billing']['tax_rate_percent'])->toBe(12.0);
    expect($saved['subscribers']['account_number_padding'])->toBe(6);
    expect($saved['internet-plans']['fup_throttle_percentage'])->toBe(25);
    expect($saved['installation-tracker']['target_sla_hours'])->toBe(24);
    expect($saved['requests']['ticket_prefix'])->toBe('TKT-');
    expect($saved['security-privacy']['enforce_two_factor_for_staff'])->toBeTrue();
});

test('system settings enforce validation rules across tabs', function () {
    Storage::fake('public');
    $user = User::factory()->create();

    $oversizedFile = UploadedFile::fake()->create('huge-logo.png', 11000, 'image/png');

    $this->actingAs($user)
        ->from(route('settings.edit'))
        ->post(route('settings.update', SettingsTab::General), [
            'company_scope' => 'invalid-scope',
            'company_logo' => $oversizedFile,
            'theme_color' => 'neon-pink',
        ])
        ->assertSessionHasErrors(['company_scope', 'company_logo', 'theme_color']);

    $this->actingAs($user)
        ->post(route('settings.update', SettingsTab::Email), [
            'mail_driver' => 'smtp',
            'smtp_host' => '',
            'smtp_port' => 70000,
            'smtp_encryption' => 'tls',
            'send_statement_email' => true,
            'send_payment_receipt_email' => true,
            'send_overdue_reminder_email' => true,
        ])
        ->assertSessionHasErrors(['smtp_host', 'smtp_port']);
});

test('personal account profile route moved to /account/profile remains accessible', function () {
    $user = User::factory()->create();

    $this->actingAs($user)
        ->get('/account')
        ->assertRedirect('/account/profile');

    $this->actingAs($user)
        ->get('/account/profile')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page->component('settings/profile'));
});
