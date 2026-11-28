export type SubscriberRouterOption = {
    id: number;
    name: string;
    host: string;
    protocol?: string;
    protocol_badge?: string;
    port?: number;
    is_active?: boolean;
    is_default?: boolean;
    location: string;
    last_status?: string;
};

export type InternetPlanOption = {
    id: number;
    mikrotik_router_id: number | null;
    name: string;
    code: string | null;
    mikrotik_profile_name: string;
    download_mbps: number | null;
    upload_mbps: number | null;
    rate_limit: string | null;
    monthly_price: number;
    is_active: boolean;
};

export type SubscriberStatusValue =
    | 'pending_onboarding'
    | 'active'
    | 'suspended'
    | 'disconnected'
    | 'ignored';

export type SubscriberBillingTypeValue = 'paid' | 'complimentary';

export type SubscriberSyncStatusValue =
    | 'synced'
    | 'pending'
    | 'failed'
    | 'not_synced';

export type SubscriberRecord = {
    id: number;
    account_number: string;
    mikrotik_router_id: number;
    router: {
        id: number;
        name: string;
        host: string;
        location: string;
        disconnection_profile_name?: string;
    } | null;
    internet_plan_id: number | null;
    internet_plan: InternetPlanOption | null;
    status: SubscriberStatusValue;
    status_label: string;
    billing_type: SubscriberBillingTypeValue;
    billing_type_label: string;
    suspension_mode: 'disable_secret' | 'switch_profile' | null;
    suspended_profile_name: string;
    suspended_reason: string;
    suspended_at: string | null;
    disconnected_at: string | null;
    onboarded_at: string | null;
    full_name: string;
    display_name: string;
    phone: string;
    email: string;
    messenger_link: string;
    street_purok: string;
    barangay: string;
    city_municipality: string;
    formatted_address: string;
    latitude: number | null;
    longitude: number | null;
    landmark: string;
    notes: string;
    pppoe_username: string;
    has_pppoe_password: boolean;
    mikrotik_secret_id: string | null;
    static_remote_address: string;
    sync_status: SubscriberSyncStatusValue;
    sync_status_label: string;
    last_synced_at: string | null;
    last_sync_error: string | null;
    installation_date: string | null;
    billing_day: number | null;
    custom_monthly_fee: number | null;
    effective_monthly_fee: number;
    current_balance: number;
    credit_balance: number;
    exempt_from_auto_disconnection: boolean;
    promise_to_pay_until: string | null;
    promise_to_pay_note: string;
    is_held_by_promise_to_pay: boolean;
    onu_serial: string;
    mac_address: string;
    nap_box_code: string;
    nap_port: string;
    created_at: string | null;
};

export type SubscriberCounts = {
    total: number;
    active: number;
    waiting_list: number;
    suspended: number;
    complimentary: number;
    disconnected: number;
    ignored: number;
    sync_failed: number;
};

export type SubscriberFilters = {
    tab: string;
    search: string;
    router_id: number | null;
    plan_id: number | null;
};

export type SubscriberConfig = {
    currency_code: string;
    require_phone_number: boolean;
    require_gps_coordinates: boolean;
    account_number_prefix: string;
    default_suspension_mode?: 'disable_secret' | 'switch_profile';
    default_disconnection_profile?: string;
};

export type LiveSessionEntry = {
    address: string;
    caller_id: string;
    uptime: string;
    session_id: string | null;
};

export type LiveSessionsPayload = {
    sessions: Record<string, LiveSessionEntry>;
    online_count: number;
    router_errors: Record<string, string>;
};

export type SingleLiveSessionPayload = {
    online: boolean;
    address?: string;
    caller_id?: string;
    uptime?: string;
    router_error?: string;
};

export type ImportProfilePreview = {
    mikrotik_profile_name: string;
    suggested_name: string;
    rate_limit: string | null;
    download_mbps: number | null;
    upload_mbps: number | null;
    existing_plan_id: number | null;
    monthly_price: number;
};

export type ImportSecretAction =
    | 'waiting_list'
    | 'complimentary'
    | 'ignore'
    | 'skip';

export type ImportSecretPreview = {
    mikrotik_secret_id: string | null;
    pppoe_username: string;
    pppoe_password: string;
    profile_name: string;
    service: string;
    disabled: boolean;
    remote_address: string | null;
    caller_id: string | null;
    comment: string;
    suggested_full_name: string;
    suggested_phone: string;
    suggested_action: ImportSecretAction;
    existing_status: string | null;
    existing_subscriber_id: number | null;
};

export type ImportPreviewResponse = {
    ok: boolean;
    message?: string;
    router?: {
        id: number;
        name: string;
        host: string;
    };
    profiles?: ImportProfilePreview[];
    secrets?: ImportSecretPreview[];
};

export function formatCurrency(amount: number, currencyCode = 'PHP'): string {
    try {
        return new Intl.NumberFormat('en-PH', {
            style: 'currency',
            currency: currencyCode || 'PHP',
            minimumFractionDigits: 2,
        }).format(amount);
    } catch {
        return `${currencyCode} ${amount.toFixed(2)}`;
    }
}

export function formatOrdinalDay(day: number | null): string {
    if (!day) {
        return '—';
    }

    const mod100 = day % 100;

    if (mod100 >= 11 && mod100 <= 13) {
        return `Every ${day}th`;
    }

    switch (day % 10) {
        case 1:
            return `Every ${day}st`;
        case 2:
            return `Every ${day}nd`;
        case 3:
            return `Every ${day}rd`;
        default:
            return `Every ${day}th`;
    }
}
