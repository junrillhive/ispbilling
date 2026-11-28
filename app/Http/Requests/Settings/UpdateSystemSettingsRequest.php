<?php

namespace App\Http\Requests\Settings;

use App\Enums\SettingsTab;
use App\Enums\ThemeColor;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateSystemSettingsRequest extends FormRequest
{
    /**
     * Boolean keys per settings tab for normalization and casting.
     *
     * @var array<string, list<string>>
     */
    private const array BOOLEAN_KEYS = [
        'general' => [
            'remove_company_logo',
        ],
        'mikrotik-config' => [
            'use_ssl_by_default',
            'auto_sync_profiles',
            'disconnect_active_session_on_suspend',
        ],
        'navigation' => [
            'enable_quick_search',
            'show_subscribers',
            'show_billing',
            'show_internet_plans',
            'show_geo_mapping',
            'show_installation_tracker',
            'show_requests',
            'show_reports',
        ],
        'email' => [
            'clear_smtp_password',
            'send_statement_email',
            'send_payment_receipt_email',
            'send_overdue_reminder_email',
        ],
        'sms-gateway' => [
            'clear_sms_api_key',
            'send_statement_sms',
            'send_payment_receipt_sms',
            'send_overdue_reminder_sms',
        ],
        'billing' => [
            'tax_inclusive',
            'auto_suspend_overdue',
        ],
        'geo-mapping' => [
            'clear_map_api_key',
            'show_nap_boxes',
            'show_fiber_routes',
            'show_subscriber_pins',
        ],
        'subscribers' => [
            'enable_subscriber_portal',
            'require_phone_number',
            'require_gps_coordinates',
            'auto_reconnect_on_payment',
        ],
        'internet-plans' => [
            'prorate_plan_changes',
            'allow_subscriber_plan_upgrade',
            'enable_burst_limit',
            'enable_data_cap',
        ],
        'installation-tracker' => [
            'allow_weekend_scheduling',
            'require_completion_photos',
            'require_customer_signature',
            'require_optical_power_reading',
            'auto_activate_billing_on_complete',
        ],
        'requests' => [
            'auto_assign_requests',
            'allow_public_plan_application',
            'allow_plan_change_requests',
            'allow_relocation_requests',
            'allow_temporary_disconnection_requests',
            'notify_staff_on_new_request',
        ],
        'user-management' => [
            'allow_staff_self_registration',
            'require_email_verification',
        ],
        'roles-permissions' => [
            'restrict_cashiers_to_assigned_router',
            'allow_technicians_to_edit_subscribers',
            'allow_cashiers_to_void_transactions',
        ],
        'security-privacy' => [
            'enforce_two_factor_for_staff',
            'mask_subscriber_pii_for_techs',
        ],
    ];

    /**
     * Integer keys for strict post-validation casting.
     *
     * @var list<string>
     */
    private const array INTEGER_KEYS = [
        'default_api_port',
        'default_ssl_port',
        'connection_timeout_seconds',
        'sync_interval_minutes',
        'smtp_port',
        'billing_generation_days_before_due',
        'payment_due_days',
        'grace_period_days',
        'default_zoom',
        'account_number_padding',
        'fup_throttle_percentage',
        'target_sla_hours',
        'auto_close_resolved_days',
        'session_timeout_minutes',
        'max_login_attempts',
        'audit_log_retention_days',
    ];

    /**
     * Float keys for strict post-validation casting.
     *
     * @var list<string>
     */
    private const array FLOAT_KEYS = [
        'tax_rate_percent',
        'late_fee_value',
        'default_latitude',
        'default_longitude',
        'default_installation_fee',
    ];

    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    /**
     * Resolve the target settings tab from the route.
     */
    public function settingsTab(): SettingsTab
    {
        $tab = $this->route('tab');

        if ($tab instanceof SettingsTab) {
            return $tab;
        }

        return SettingsTab::from((string) $tab);
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return match ($this->settingsTab()) {
            SettingsTab::General => [
                'router_id' => ['nullable', 'integer', 'min:1'],
                'company_scope' => ['required', 'string', Rule::in(['all', 'per_router'])],
                'company_name' => ['nullable', 'string', 'max:255'],
                'company_logo' => ['nullable', 'image', 'mimes:png,jpg,jpeg,gif,webp', 'max:10240'],
                'remove_company_logo' => ['sometimes', 'boolean'],
                'theme_color' => ['required', 'string', Rule::enum(ThemeColor::class)],
            ],
            SettingsTab::MikrotikConfig => [
                'default_api_port' => ['required', 'integer', 'between:1,65535'],
                'default_ssl_port' => ['required', 'integer', 'between:1,65535'],
                'use_ssl_by_default' => ['required', 'boolean'],
                'connection_timeout_seconds' => ['required', 'integer', 'between:1,120'],
                'sync_interval_minutes' => ['required', 'integer', 'between:1,1440'],
                'auto_sync_profiles' => ['required', 'boolean'],
                'disconnect_active_session_on_suspend' => ['required', 'boolean'],
            ],
            SettingsTab::Navigation => [
                'default_landing_page' => [
                    'required',
                    'string',
                    Rule::in(['dashboard', 'subscribers', 'billing', 'installation_tracker', 'requests']),
                ],
                'sidebar_default_state' => ['required', 'string', Rule::in(['expanded', 'collapsed'])],
                'enable_quick_search' => ['required', 'boolean'],
                'show_subscribers' => ['required', 'boolean'],
                'show_billing' => ['required', 'boolean'],
                'show_internet_plans' => ['required', 'boolean'],
                'show_geo_mapping' => ['required', 'boolean'],
                'show_installation_tracker' => ['required', 'boolean'],
                'show_requests' => ['required', 'boolean'],
                'show_reports' => ['required', 'boolean'],
            ],
            SettingsTab::Email => [
                'mail_driver' => ['required', 'string', Rule::in(['system', 'smtp'])],
                'mail_from_name' => ['nullable', 'string', 'max:120'],
                'mail_from_address' => ['nullable', 'email', 'max:255'],
                'mail_reply_to_address' => ['nullable', 'email', 'max:255'],
                'smtp_host' => [
                    'nullable',
                    'string',
                    'max:255',
                    Rule::requiredIf(fn (): bool => $this->input('mail_driver') === 'smtp'),
                ],
                'smtp_port' => ['required', 'integer', 'between:1,65535'],
                'smtp_encryption' => ['required', 'string', Rule::in(['tls', 'ssl', 'none'])],
                'smtp_username' => ['nullable', 'string', 'max:255'],
                'smtp_password' => ['nullable', 'string', 'max:500'],
                'clear_smtp_password' => ['sometimes', 'boolean'],
                'send_statement_email' => ['required', 'boolean'],
                'send_payment_receipt_email' => ['required', 'boolean'],
                'send_overdue_reminder_email' => ['required', 'boolean'],
            ],
            SettingsTab::SmsGateway => [
                'sms_provider' => ['required', 'string', Rule::in(['disabled', 'semaphore', 'twilio', 'http_webhook'])],
                'sms_sender_name' => ['nullable', 'string', 'max:40'],
                'sms_api_url' => ['nullable', 'url', 'max:255'],
                'sms_api_key' => ['nullable', 'string', 'max:500'],
                'clear_sms_api_key' => ['sometimes', 'boolean'],
                'send_statement_sms' => ['required', 'boolean'],
                'send_payment_receipt_sms' => ['required', 'boolean'],
                'send_overdue_reminder_sms' => ['required', 'boolean'],
            ],
            SettingsTab::Billing => [
                'currency_code' => ['required', 'string', Rule::in(['PHP', 'USD', 'EUR', 'GBP', 'IDR', 'MYR'])],
                'invoice_prefix' => ['required', 'string', 'max:20'],
                'tax_rate_percent' => ['required', 'numeric', 'between:0,100'],
                'tax_inclusive' => ['required', 'boolean'],
                'billing_generation_days_before_due' => ['required', 'integer', 'between:0,30'],
                'payment_due_days' => ['required', 'integer', 'between:1,60'],
                'grace_period_days' => ['required', 'integer', 'between:0,30'],
                'auto_suspend_overdue' => ['required', 'boolean'],
                'overdue_suspension_mode' => ['sometimes', 'string', Rule::in(['disable_secret', 'switch_profile'])],
                'overdue_suspended_profile_name' => ['nullable', 'string', 'max:120'],
                'auto_disconnect_time' => ['sometimes', 'string', 'regex:/^([01]\d|2[0-3]):[0-5]\d$/'],
                'late_fee_type' => ['required', 'string', Rule::in(['none', 'fixed', 'percentage'])],
                'late_fee_value' => ['required', 'numeric', 'min:0', 'max:100000'],
                'statement_footer_notes' => ['nullable', 'string', 'max:2000'],
            ],
            SettingsTab::GeoMapping => [
                'map_provider' => ['required', 'string', Rule::in(['openstreetmap', 'google_maps', 'mapbox'])],
                'map_api_key' => ['nullable', 'string', 'max:500'],
                'clear_map_api_key' => ['sometimes', 'boolean'],
                'default_latitude' => ['required', 'numeric', 'between:-90,90'],
                'default_longitude' => ['required', 'numeric', 'between:-180,180'],
                'default_zoom' => ['required', 'integer', 'between:1,20'],
                'distance_unit' => ['required', 'string', Rule::in(['km', 'mi'])],
                'show_nap_boxes' => ['required', 'boolean'],
                'show_fiber_routes' => ['required', 'boolean'],
                'show_subscriber_pins' => ['required', 'boolean'],
            ],
            SettingsTab::Subscribers => [
                'account_number_prefix' => ['required', 'string', 'max:20'],
                'account_number_padding' => ['required', 'integer', 'between:3,10'],
                'default_connection_type' => [
                    'required',
                    'string',
                    Rule::in(['pppoe', 'hotspot', 'static_ip', 'dhcp']),
                ],
                'enable_subscriber_portal' => ['required', 'boolean'],
                'require_phone_number' => ['required', 'boolean'],
                'require_gps_coordinates' => ['required', 'boolean'],
                'auto_reconnect_on_payment' => ['required', 'boolean'],
            ],
            SettingsTab::InternetPlans => [
                'default_billing_cycle' => [
                    'required',
                    'string',
                    Rule::in(['monthly', 'quarterly', 'semi_annual', 'annual']),
                ],
                'speed_unit' => ['required', 'string', Rule::in(['mbps', 'kbps', 'gbps'])],
                'prorate_plan_changes' => ['required', 'boolean'],
                'allow_subscriber_plan_upgrade' => ['required', 'boolean'],
                'enable_burst_limit' => ['required', 'boolean'],
                'enable_data_cap' => ['required', 'boolean'],
                'fup_throttle_percentage' => ['required', 'integer', 'between:5,100'],
            ],
            SettingsTab::InstallationTracker => [
                'job_order_prefix' => ['required', 'string', 'max:20'],
                'target_sla_hours' => ['required', 'integer', 'between:1,720'],
                'default_installation_fee' => ['required', 'numeric', 'min:0', 'max:1000000'],
                'allow_weekend_scheduling' => ['required', 'boolean'],
                'require_completion_photos' => ['required', 'boolean'],
                'require_customer_signature' => ['required', 'boolean'],
                'require_optical_power_reading' => ['required', 'boolean'],
                'auto_activate_billing_on_complete' => ['required', 'boolean'],
            ],
            SettingsTab::Requests => [
                'ticket_prefix' => ['required', 'string', 'max:20'],
                'auto_assign_requests' => ['required', 'boolean'],
                'auto_close_resolved_days' => ['required', 'integer', 'between:0,90'],
                'allow_public_plan_application' => ['required', 'boolean'],
                'allow_plan_change_requests' => ['required', 'boolean'],
                'allow_relocation_requests' => ['required', 'boolean'],
                'allow_temporary_disconnection_requests' => ['required', 'boolean'],
                'notify_staff_on_new_request' => ['required', 'boolean'],
            ],
            SettingsTab::UserManagement => [
                'allow_staff_self_registration' => ['required', 'boolean'],
                'require_email_verification' => ['required', 'boolean'],
                'default_staff_role' => ['required', 'string', Rule::in(['admin', 'cashier', 'technician', 'noc'])],
            ],
            SettingsTab::RolesPermissions => [
                'restrict_cashiers_to_assigned_router' => ['required', 'boolean'],
                'allow_technicians_to_edit_subscribers' => ['required', 'boolean'],
                'allow_cashiers_to_void_transactions' => ['required', 'boolean'],
            ],
            SettingsTab::SecurityPrivacy => [
                'enforce_two_factor_for_staff' => ['required', 'boolean'],
                'session_timeout_minutes' => ['required', 'integer', 'between:5,1440'],
                'max_login_attempts' => ['required', 'integer', 'between:3,20'],
                'ip_allowlist' => ['nullable', 'string', 'max:2000'],
                'audit_log_retention_days' => ['required', 'integer', 'between:30,3650'],
                'mask_subscriber_pii_for_techs' => ['required', 'boolean'],
                'privacy_policy_url' => ['nullable', 'url', 'max:255'],
                'data_protection_email' => ['nullable', 'email', 'max:255'],
            ],
        };
    }

    /**
     * Return type-cast validated settings values ready for persistence.
     *
     * @return array<string, mixed>
     */
    public function validatedSettings(): array
    {
        /** @var array<string, mixed> $validated */
        $validated = $this->validated();
        unset($validated['router_id']);

        $tabKey = $this->settingsTab()->value;
        $booleanKeys = self::BOOLEAN_KEYS[$tabKey];

        foreach ($validated as $key => $value) {
            if (in_array($key, $booleanKeys, true)) {
                $validated[$key] = filter_var($value, FILTER_VALIDATE_BOOLEAN);
            } elseif (in_array($key, self::INTEGER_KEYS, true) && $value !== null) {
                $validated[$key] = (int) $value;
            } elseif (in_array($key, self::FLOAT_KEYS, true) && $value !== null) {
                $validated[$key] = (float) $value;
            } elseif ($value === null && ! in_array($key, ['company_logo'], true)) {
                $validated[$key] = '';
            }
        }

        return $validated;
    }

    /**
     * Normalize string boolean values sent via multipart FormData.
     */
    protected function prepareForValidation(): void
    {
        $tab = $this->route('tab');
        $tabKey = $tab instanceof SettingsTab ? $tab->value : (string) $tab;
        $booleanKeys = self::BOOLEAN_KEYS[$tabKey] ?? [];

        $normalized = [];

        foreach ($booleanKeys as $key) {
            if ($this->has($key)) {
                $raw = $this->input($key);

                if ($raw === 'true' || $raw === '1' || $raw === 1 || $raw === true) {
                    $normalized[$key] = true;
                } elseif ($raw === 'false' || $raw === '0' || $raw === 0 || $raw === false) {
                    $normalized[$key] = false;
                }
            }
        }

        if ($normalized !== []) {
            $this->merge($normalized);
        }
    }
}
