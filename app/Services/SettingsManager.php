<?php

namespace App\Services;

use App\Enums\SettingsTab;
use App\Enums\ThemeColor;
use App\Models\Setting;
use Illuminate\Database\QueryException;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Storage;

class SettingsManager
{
    /**
     * Keys whose values must be encrypted at rest and never exposed in plain text to the client.
     *
     * @var list<string>
     */
    private const array ENCRYPTED_KEYS = [
        'smtp_password',
        'sms_api_key',
        'map_api_key',
    ];

    /**
     * Return default values for all settings tabs.
     *
     * @return array<string, array<string, mixed>>
     */
    public function defaults(): array
    {
        return [
            SettingsTab::General->value => [
                'company_scope' => 'all',
                'company_name' => '',
                'company_logo_path' => null,
                'theme_color' => ThemeColor::Blue->value,
            ],
            SettingsTab::MikrotikConfig->value => [
                'default_api_port' => 8728,
                'default_ssl_port' => 8729,
                'use_ssl_by_default' => false,
                'connection_timeout_seconds' => 10,
                'sync_interval_minutes' => 5,
                'auto_sync_profiles' => true,
                'disconnect_active_session_on_suspend' => true,
            ],
            SettingsTab::Navigation->value => [
                'default_landing_page' => 'dashboard',
                'sidebar_default_state' => 'expanded',
                'enable_quick_search' => true,
                'show_subscribers' => true,
                'show_billing' => true,
                'show_internet_plans' => true,
                'show_geo_mapping' => true,
                'show_installation_tracker' => true,
                'show_requests' => true,
                'show_reports' => true,
            ],
            SettingsTab::Email->value => [
                'mail_driver' => 'system',
                'mail_from_name' => '',
                'mail_from_address' => '',
                'mail_reply_to_address' => '',
                'smtp_host' => '',
                'smtp_port' => 587,
                'smtp_encryption' => 'tls',
                'smtp_username' => '',
                'smtp_password' => null,
                'send_statement_email' => true,
                'send_payment_receipt_email' => true,
                'send_overdue_reminder_email' => true,
            ],
            SettingsTab::SmsGateway->value => [
                'sms_provider' => 'disabled',
                'sms_sender_name' => '',
                'sms_api_url' => '',
                'sms_api_key' => null,
                'send_statement_sms' => false,
                'send_payment_receipt_sms' => false,
                'send_overdue_reminder_sms' => false,
            ],
            SettingsTab::Billing->value => [
                'currency_code' => 'PHP',
                'invoice_prefix' => 'SOA-',
                'tax_rate_percent' => 0,
                'tax_inclusive' => false,
                'billing_generation_days_before_due' => 7,
                'payment_due_days' => 7,
                'grace_period_days' => 3,
                'auto_suspend_overdue' => true,
                'overdue_suspension_mode' => 'switch_profile',
                'overdue_suspended_profile_name' => 'PaymentDisconnection',
                'auto_disconnect_time' => '07:00',
                'late_fee_type' => 'none',
                'late_fee_value' => 0,
                'statement_footer_notes' => '',
            ],
            SettingsTab::GeoMapping->value => [
                'map_provider' => 'openstreetmap',
                'map_api_key' => null,
                'default_latitude' => 14.5995,
                'default_longitude' => 120.9842,
                'default_zoom' => 13,
                'distance_unit' => 'km',
                'show_nap_boxes' => true,
                'show_fiber_routes' => true,
                'show_subscriber_pins' => true,
            ],
            SettingsTab::Subscribers->value => [
                'account_number_prefix' => 'SUB-',
                'account_number_padding' => 5,
                'default_connection_type' => 'pppoe',
                'enable_subscriber_portal' => true,
                'require_phone_number' => true,
                'require_gps_coordinates' => false,
                'auto_reconnect_on_payment' => true,
            ],
            SettingsTab::InternetPlans->value => [
                'default_billing_cycle' => 'monthly',
                'speed_unit' => 'mbps',
                'prorate_plan_changes' => true,
                'allow_subscriber_plan_upgrade' => true,
                'enable_burst_limit' => false,
                'enable_data_cap' => false,
                'fup_throttle_percentage' => 30,
            ],
            SettingsTab::InstallationTracker->value => [
                'job_order_prefix' => 'JO-',
                'target_sla_hours' => 48,
                'default_installation_fee' => 1500,
                'allow_weekend_scheduling' => true,
                'require_completion_photos' => true,
                'require_customer_signature' => true,
                'require_optical_power_reading' => true,
                'auto_activate_billing_on_complete' => true,
            ],
            SettingsTab::Requests->value => [
                'ticket_prefix' => 'REQ-',
                'auto_assign_requests' => false,
                'auto_close_resolved_days' => 7,
                'allow_public_plan_application' => true,
                'allow_plan_change_requests' => true,
                'allow_relocation_requests' => true,
                'allow_temporary_disconnection_requests' => true,
                'notify_staff_on_new_request' => true,
            ],
            SettingsTab::UserManagement->value => [
                'allow_staff_self_registration' => false,
                'require_email_verification' => true,
                'default_staff_role' => 'cashier',
            ],
            SettingsTab::RolesPermissions->value => [
                'restrict_cashiers_to_assigned_router' => false,
                'allow_technicians_to_edit_subscribers' => false,
                'allow_cashiers_to_void_transactions' => false,
            ],
            SettingsTab::SecurityPrivacy->value => [
                'enforce_two_factor_for_staff' => false,
                'session_timeout_minutes' => 120,
                'max_login_attempts' => 5,
                'ip_allowlist' => '',
                'audit_log_retention_days' => 365,
                'mask_subscriber_pii_for_techs' => false,
                'privacy_policy_url' => '',
                'data_protection_email' => '',
            ],
        ];
    }

    /**
     * Retrieve all settings merged over defaults for a given tenant/router context,
     * sanitized for client-side Inertia rendering.
     *
     * @return array<string, array<string, mixed>>
     */
    public function forClient(?int $tenantId = null, ?int $routerId = null): array
    {
        $resolved = $this->all($tenantId, $routerId);

        $logoPath = $resolved[SettingsTab::General->value]['company_logo_path'] ?? null;
        $resolved[SettingsTab::General->value]['company_logo_url'] = is_string($logoPath) && $logoPath !== ''
            ? $this->logoUrl($logoPath)
            : null;
        unset($resolved[SettingsTab::General->value]['company_logo_path']);

        $smtpPassword = $resolved[SettingsTab::Email->value]['smtp_password'] ?? null;
        $resolved[SettingsTab::Email->value]['has_smtp_password'] = is_string($smtpPassword) && $smtpPassword !== '';
        $resolved[SettingsTab::Email->value]['smtp_password'] = '';

        $smsApiKey = $resolved[SettingsTab::SmsGateway->value]['sms_api_key'] ?? null;
        $resolved[SettingsTab::SmsGateway->value]['has_sms_api_key'] = is_string($smsApiKey) && $smsApiKey !== '';
        $resolved[SettingsTab::SmsGateway->value]['sms_api_key'] = '';

        $mapApiKey = $resolved[SettingsTab::GeoMapping->value]['map_api_key'] ?? null;
        $resolved[SettingsTab::GeoMapping->value]['has_map_api_key'] = is_string($mapApiKey) && $mapApiKey !== '';
        $resolved[SettingsTab::GeoMapping->value]['map_api_key'] = '';

        return $resolved;
    }

    /**
     * Retrieve all raw settings (with decrypted values) merged over defaults.
     *
     * @return array<string, array<string, mixed>>
     */
    public function all(?int $tenantId = null, ?int $routerId = null): array
    {
        $settings = $this->defaults();

        try {
            $stored = Setting::query()
                ->forContext($tenantId, $routerId)
                ->get();
        } catch (QueryException) {
            return $settings;
        }

        foreach ($stored as $row) {
            if (isset($settings[$row->group]) && array_key_exists($row->key, $settings[$row->group])) {
                $settings[$row->group][$row->key] = $row->decodedValue();
            }
        }

        if ($routerId !== null) {
            try {
                $globalGeneral = Setting::query()
                    ->forContext($tenantId, null)
                    ->where('group', SettingsTab::General->value)
                    ->whereIn('key', ['company_scope', 'theme_color'])
                    ->get();

                foreach ($globalGeneral as $row) {
                    $settings[SettingsTab::General->value][$row->key] = $row->decodedValue();
                }
            } catch (QueryException) {
                // Keep defaults when unmigrated.
            }
        }

        return $settings;
    }

    /**
     * Persist validated settings for a given tab and scope.
     *
     * @param  array<string, mixed>  $values
     */
    public function updateTab(
        SettingsTab $tab,
        array $values,
        ?int $tenantId = null,
        ?int $routerId = null,
    ): void {
        $group = $tab->value;
        $allowedDefaults = $this->defaults()[$group];

        if ($tab === SettingsTab::General) {
            $this->handleGeneralLogo($values, $tenantId, $routerId);
            unset($values['company_logo'], $values['remove_company_logo']);

            if ($routerId !== null) {
                $globalOnly = [];

                foreach (['company_scope', 'theme_color'] as $globalKey) {
                    if (array_key_exists($globalKey, $values)) {
                        $globalOnly[$globalKey] = $values[$globalKey];
                        unset($values[$globalKey]);
                    }
                }

                if ($globalOnly !== []) {
                    $this->upsertKeyValues($group, $globalOnly, $allowedDefaults, $tenantId, null);
                }
            }
        }

        foreach (self::ENCRYPTED_KEYS as $secretKey) {
            $clearFlag = 'clear_'.$secretKey;
            $shouldClear = (bool) ($values[$clearFlag] ?? false);
            unset($values[$clearFlag]);

            if ($shouldClear) {
                $values[$secretKey] = null;
            } elseif (array_key_exists($secretKey, $values) && ($values[$secretKey] === null || $values[$secretKey] === '')) {
                unset($values[$secretKey]);
            }
        }

        $this->upsertKeyValues($group, $values, $allowedDefaults, $tenantId, $routerId);
        $this->forgetCache($tenantId);
    }

    /**
     * Retrieve lightweight shared props for layout branding, theme color, and navigation.
     *
     * @return array{
     *     companyName: string,
     *     companyLogoUrl: string|null,
     *     themeColor: string,
     *     navigation: array<string, mixed>
     * }
     */
    public function sharedProps(?int $tenantId = null): array
    {
        return Cache::remember(
            $this->cacheKey($tenantId),
            now()->addHours(6),
            function () use ($tenantId): array {
                $all = $this->all($tenantId, null);
                $general = $all[SettingsTab::General->value];
                $logoPath = $general['company_logo_path'] ?? null;

                return [
                    'companyName' => is_string($general['company_name']) ? $general['company_name'] : '',
                    'companyLogoUrl' => is_string($logoPath) && $logoPath !== '' ? $this->logoUrl($logoPath) : null,
                    'themeColor' => is_string($general['theme_color']) ? $general['theme_color'] : ThemeColor::Blue->value,
                    'navigation' => $all[SettingsTab::Navigation->value],
                ];
            },
        );
    }

    /**
     * Resolve the active theme color string safely.
     */
    public function themeColor(?int $tenantId = null): string
    {
        return $this->sharedProps($tenantId)['themeColor'];
    }

    /**
     * Clear the cached shared settings for a tenant.
     */
    public function forgetCache(?int $tenantId = null): void
    {
        Cache::forget($this->cacheKey($tenantId));
    }

    /**
     * Format a root-relative URL for a stored company logo.
     */
    public function logoUrl(string $path): string
    {
        return '/storage/'.ltrim($path, '/');
    }

    /**
     * Handle uploading or removing the company logo for the General tab.
     *
     * @param  array<string, mixed>  $values
     */
    private function handleGeneralLogo(array &$values, ?int $tenantId, ?int $routerId): void
    {
        $existingSetting = Setting::query()
            ->forContext($tenantId, $routerId)
            ->where('group', SettingsTab::General->value)
            ->where('key', 'company_logo_path')
            ->first();

        $existingPath = $existingSetting?->decodedValue();
        $uploadedFile = $values['company_logo'] ?? null;
        $shouldRemove = (bool) ($values['remove_company_logo'] ?? false);

        if ($uploadedFile instanceof UploadedFile) {
            if (is_string($existingPath) && $existingPath !== '') {
                Storage::disk('public')->delete($existingPath);
            }

            $values['company_logo_path'] = $uploadedFile->store('company-logos', 'public');

            return;
        }

        if ($shouldRemove) {
            if (is_string($existingPath) && $existingPath !== '') {
                Storage::disk('public')->delete($existingPath);
            }

            $values['company_logo_path'] = null;
        }
    }

    /**
     * Upsert validated key-value rows in a single batch query.
     *
     * @param  array<string, mixed>  $values
     * @param  array<string, mixed>  $allowedDefaults
     */
    private function upsertKeyValues(
        string $group,
        array $values,
        array $allowedDefaults,
        ?int $tenantId,
        ?int $routerId,
    ): void {
        $now = now();
        $rows = [];

        foreach ($values as $key => $value) {
            if (! array_key_exists($key, $allowedDefaults)) {
                continue;
            }

            $isEncrypted = in_array($key, self::ENCRYPTED_KEYS, true);

            $rows[] = [
                'tenant_id' => $tenantId,
                'router_id' => $routerId,
                'scope_key' => Setting::buildScopeKey($group, $key, $tenantId, $routerId),
                'group' => $group,
                'key' => $key,
                'value' => Setting::encodeValue($value, $isEncrypted),
                'is_encrypted' => $isEncrypted,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }

        if ($rows === []) {
            return;
        }

        Setting::query()->upsert(
            $rows,
            ['scope_key'],
            ['value', 'is_encrypted', 'updated_at'],
        );
    }

    /**
     * Build the cache key for shared settings.
     */
    private function cacheKey(?int $tenantId): string
    {
        return sprintf('system_settings.shared.%s', $tenantId ?? 'global');
    }
}
