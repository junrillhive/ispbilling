export type SettingsTabSlug =
    | 'general'
    | 'mikrotik-config'
    | 'navigation'
    | 'email'
    | 'sms-gateway'
    | 'billing'
    | 'geo-mapping'
    | 'subscribers'
    | 'internet-plans'
    | 'installation-tracker'
    | 'requests'
    | 'user-management'
    | 'roles-permissions'
    | 'security-privacy';

export type ThemeColorValue =
    | 'blue'
    | 'green'
    | 'purple'
    | 'red'
    | 'orange'
    | 'slate';

export type MikrotikProtocolValue =
    | 'api'
    | 'api_ssl'
    | 'rest_https'
    | 'rest_http';

export type MikrotikProtocolOption = {
    value: MikrotikProtocolValue;
    label: string;
    badge: string;
    defaultPort: number;
    usesSsl: boolean;
};

export type MikrotikRouterItem = {
    id: number;
    name: string;
    host: string;
    protocol: MikrotikProtocolValue;
    protocol_badge: string;
    port: number;
    username: string;
    has_password: boolean;
    verify_ssl: boolean;
    timeout_seconds: number;
    is_active: boolean;
    is_default: boolean;
    location: string;
    disconnection_profile_name: string;
    notes: string;
    last_status: 'online' | 'offline' | 'untested';
    last_connected_at: string | null;
    last_error: string | null;
    router_identity: string | null;
    routeros_version: string | null;
    board_name: string | null;
    uptime: string | null;
};

export type MikrotikDraftTestResponse = {
    online: boolean;
    message: string;
    identity?: string;
    version?: string;
    board_name?: string;
    uptime?: string;
    latency_ms?: number;
};

export type SettingsTabOption = {
    slug: SettingsTabSlug;
    label: string;
};

export type ThemeColorOption = {
    value: ThemeColorValue;
    label: string;
    hex: string;
};

export type RouterOption = {
    id: number;
    name: string;
};

export type GeneralSettings = {
    company_scope: 'all' | 'per_router';
    company_name: string;
    company_logo_url: string | null;
    theme_color: ThemeColorValue;
};

export type MikrotikConfigSettings = {
    default_api_port: number;
    default_ssl_port: number;
    use_ssl_by_default: boolean;
    connection_timeout_seconds: number;
    sync_interval_minutes: number;
    auto_sync_profiles: boolean;
    disconnect_active_session_on_suspend: boolean;
};

export type NavigationSettings = {
    default_landing_page:
        | 'dashboard'
        | 'subscribers'
        | 'billing'
        | 'installation_tracker'
        | 'requests';
    sidebar_default_state: 'expanded' | 'collapsed';
    enable_quick_search: boolean;
    show_subscribers: boolean;
    show_billing: boolean;
    show_internet_plans: boolean;
    show_geo_mapping: boolean;
    show_installation_tracker: boolean;
    show_requests: boolean;
    show_reports: boolean;
};

export type EmailSettings = {
    mail_driver: 'system' | 'smtp';
    mail_from_name: string;
    mail_from_address: string;
    mail_reply_to_address: string;
    smtp_host: string;
    smtp_port: number;
    smtp_encryption: 'tls' | 'ssl' | 'none';
    smtp_username: string;
    smtp_password: string;
    has_smtp_password: boolean;
    send_statement_email: boolean;
    send_payment_receipt_email: boolean;
    send_overdue_reminder_email: boolean;
};

export type BillingSettings = {
    currency_code: 'PHP' | 'USD' | 'EUR' | 'GBP' | 'IDR' | 'MYR';
    invoice_prefix: string;
    tax_rate_percent: number;
    tax_inclusive: boolean;
    billing_generation_days_before_due: number;
    payment_due_days: number;
    grace_period_days: number;
    auto_suspend_overdue: boolean;
    overdue_suspension_mode: 'disable_secret' | 'switch_profile';
    overdue_suspended_profile_name: string;
    auto_disconnect_time: string;
    late_fee_type: 'none' | 'fixed' | 'percentage';
    late_fee_value: number;
    statement_footer_notes: string;
};

export type GeoMappingSettings = {
    map_provider: 'openstreetmap' | 'google_maps' | 'mapbox';
    map_api_key: string;
    has_map_api_key: boolean;
    default_latitude: number;
    default_longitude: number;
    default_zoom: number;
    distance_unit: 'km' | 'mi';
    show_nap_boxes: boolean;
    show_fiber_routes: boolean;
    show_subscriber_pins: boolean;
};

export type SubscribersSettings = {
    account_number_prefix: string;
    account_number_padding: number;
    default_connection_type: 'pppoe' | 'hotspot' | 'static_ip' | 'dhcp';
    enable_subscriber_portal: boolean;
    require_phone_number: boolean;
    require_gps_coordinates: boolean;
    auto_reconnect_on_payment: boolean;
};

export type InternetPlansSettings = {
    default_billing_cycle: 'monthly' | 'quarterly' | 'semi_annual' | 'annual';
    speed_unit: 'mbps' | 'kbps' | 'gbps';
    prorate_plan_changes: boolean;
    allow_subscriber_plan_upgrade: boolean;
    enable_burst_limit: boolean;
    enable_data_cap: boolean;
    fup_throttle_percentage: number;
};

export type InstallationTrackerSettings = {
    job_order_prefix: string;
    target_sla_hours: number;
    default_installation_fee: number;
    allow_weekend_scheduling: boolean;
    require_completion_photos: boolean;
    require_customer_signature: boolean;
    require_optical_power_reading: boolean;
    auto_activate_billing_on_complete: boolean;
};

export type RequestsSettings = {
    ticket_prefix: string;
    auto_assign_requests: boolean;
    auto_close_resolved_days: number;
    allow_public_plan_application: boolean;
    allow_plan_change_requests: boolean;
    allow_relocation_requests: boolean;
    allow_temporary_disconnection_requests: boolean;
    notify_staff_on_new_request: boolean;
};

export type SecurityPrivacySettings = {
    enforce_two_factor_for_staff: boolean;
    session_timeout_minutes: number;
    max_login_attempts: number;
    ip_allowlist: string;
    audit_log_retention_days: number;
    mask_subscriber_pii_for_techs: boolean;
    privacy_policy_url: string;
    data_protection_email: string;
};

export type SmsGatewaySettings = {
    sms_provider: 'disabled' | 'semaphore' | 'twilio' | 'http_webhook';
    sms_sender_name: string;
    sms_api_url: string;
    sms_api_key: string;
    has_sms_api_key: boolean;
    send_statement_sms: boolean;
    send_payment_receipt_sms: boolean;
    send_overdue_reminder_sms: boolean;
};

export type UserManagementSettings = {
    allow_staff_self_registration: boolean;
    require_email_verification: boolean;
    default_staff_role: 'admin' | 'cashier' | 'technician' | 'noc';
};

export type RolesPermissionsSettings = {
    restrict_cashiers_to_assigned_router: boolean;
    allow_technicians_to_edit_subscribers: boolean;
    allow_cashiers_to_void_transactions: boolean;
};

export type SystemSettingsMap = {
    general: GeneralSettings;
    'mikrotik-config': MikrotikConfigSettings;
    navigation: NavigationSettings;
    email: EmailSettings;
    'sms-gateway': SmsGatewaySettings;
    billing: BillingSettings;
    'geo-mapping': GeoMappingSettings;
    subscribers: SubscribersSettings;
    'internet-plans': InternetPlansSettings;
    'installation-tracker': InstallationTrackerSettings;
    requests: RequestsSettings;
    'user-management': UserManagementSettings;
    'roles-permissions': RolesPermissionsSettings;
    'security-privacy': SecurityPrivacySettings;
};

export type SharedSystemSettings = {
    companyName: string;
    companyLogoUrl: string | null;
    themeColor: ThemeColorValue;
    navigation: NavigationSettings;
};
