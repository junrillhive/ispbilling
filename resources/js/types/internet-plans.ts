import type {
    SubscriberRouterOption,
    SubscriberSyncStatusValue,
} from '@/types/subscribers';

export type InternetPlanCategoryValue =
    | 'residential'
    | 'business'
    | 'promo'
    | 'complimentary';

export type InternetPlanCategoryOption = {
    value: InternetPlanCategoryValue;
    label: string;
};

export type InternetPlanRecord = {
    id: number;
    mikrotik_router_id: number | null;
    router: {
        id: number;
        name: string;
        host: string;
    } | null;
    name: string;
    code: string | null;
    category: InternetPlanCategoryValue;
    category_label: string;
    mikrotik_profile_name: string;
    mikrotik_profile_id: string | null;
    download_mbps: number | null;
    upload_mbps: number | null;
    rate_limit: string | null;
    resolved_rate_limit: string | null;
    monthly_price: number;
    billing_cycle: string;
    is_active: boolean;
    is_public: boolean;
    sync_status: SubscriberSyncStatusValue;
    sync_status_label: string;
    last_synced_at: string | null;
    last_sync_error: string | null;
    subscribers_count: number;
    active_subscribers_count: number;
};

export type InternetPlanKpis = {
    active_plans: number;
    public_plans: number;
    assigned_subscribers: number;
    estimated_mrr: number;
};

export type InternetPlanFilters = {
    category: string;
    router_id: string;
    search: string;
};

export type InternetPlanConfig = {
    currency_code: string;
    default_billing_cycle: string;
    speed_unit: string;
};

export type ProfileImportPreviewRow = {
    mikrotik_profile_id: string | null;
    mikrotik_profile_name: string;
    suggested_name: string;
    category: InternetPlanCategoryValue;
    rate_limit: string | null;
    download_mbps: number | null;
    upload_mbps: number | null;
    monthly_price: number;
    is_public: boolean;
    existing_plan_id: number | null;
};

export type ProfileImportPreviewResponse = {
    ok: boolean;
    message?: string;
    router?: {
        id: number;
        name: string;
        host: string;
    };
    profiles?: ProfileImportPreviewRow[];
};

export type PlanRouterOption = SubscriberRouterOption;
