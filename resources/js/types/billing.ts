export type InvoiceStatusValue =
    | 'unpaid'
    | 'partially_paid'
    | 'paid'
    | 'overdue'
    | 'void';

export type InvoiceItemRecord = {
    id: number;
    type: string;
    type_label: string;
    is_deduction: boolean;
    description: string;
    quantity: number;
    unit_price: number;
    amount: number;
};

export type InvoiceRecord = {
    id: number;
    invoice_number: string;
    subscriber_id: number;
    subscriber: {
        id: number;
        account_number: string;
        display_name: string;
        pppoe_username: string;
        phone: string;
        formatted_address: string;
        status: string;
        credit_balance: number;
        plan_name: string | null;
    } | null;
    mikrotik_router_id: number | null;
    router_name: string | null;
    billing_period_start: string | null;
    billing_period_end: string | null;
    issue_date: string;
    due_date: string;
    subtotal: number;
    discount_amount: number;
    tax_amount: number;
    penalty_amount: number;
    credit_applied_amount: number;
    total_amount: number;
    amount_paid: number;
    balance_due: number;
    status: InvoiceStatusValue;
    status_label: string;
    is_open: boolean;
    is_recurring: boolean;
    late_fee_applied_at: string | null;
    paid_at: string | null;
    voided_at: string | null;
    void_reason: string | null;
    notes: string;
    items: InvoiceItemRecord[];
};

export type TransactionRecord = {
    id: number;
    receipt_number: string;
    reference_number: string;
    subscriber_id: number;
    subscriber: {
        id: number;
        account_number: string;
        display_name: string;
        pppoe_username: string;
        phone: string;
        formatted_address: string;
    } | null;
    invoice_id: number | null;
    invoice_number: string | null;
    collected_by_name: string;
    payment_method: string;
    payment_method_label: string;
    amount: number;
    applied_to_invoice_amount: number;
    credited_to_wallet_amount: number;
    paid_at: string;
    paid_at_formatted: string;
    status: 'posted' | 'voided';
    status_label: string;
    voided_at: string | null;
    voided_by_name: string | null;
    void_reason: string;
    notes: string;
};

export type PaymentMethodOption = {
    value: string;
    label: string;
};

export type InvoiceItemTypeOption = {
    value: string;
    label: string;
    is_deduction: boolean;
};

export type BillingKpis = {
    billed_this_month: number;
    open_receivables: number;
    overdue_amount: number;
    overdue_count: number;
    collected_this_month: number;
};

export type CollectionKpis = {
    today_total: number;
    month_total: number;
    month_cash: number;
    month_ewallet: number;
    month_bank_other: number;
};

export type BillingSubscriberOption = {
    id: number;
    account_number: string;
    display_name: string;
    pppoe_username: string;
    effective_monthly_fee?: number;
    current_balance: number;
    credit_balance: number;
    open_invoices?: {
        id: number;
        invoice_number: string;
        due_date: string;
        balance_due: number;
        status: string;
    }[];
};

export type DisconnectionQueueItem = {
    subscriber_id: number;
    account_number: string;
    display_name: string;
    pppoe_username: string;
    router_name: string;
    invoice_id: number;
    invoice_number: string;
    due_date: string;
    days_past_due: number;
    balance_due: number;
    total_subscriber_balance: number;
    has_static_ip: boolean;
    target_mode: 'disable_secret' | 'switch_profile';
    target_profile: string | null;
    queue_status: 'ready' | 'held_promise_to_pay' | 'vip_exempt';
    promise_to_pay_until: string | null;
    promise_to_pay_note: string;
};

export type DisconnectionLogEntry = {
    id: number;
    subscriber_id: number;
    subscriber: {
        id: number;
        account_number: string;
        display_name: string;
        pppoe_username: string;
    } | null;
    router_name: string | null;
    invoice_number: string | null;
    triggered_by_name: string;
    action: string;
    action_label: string;
    trigger_source: string;
    suspension_mode: string | null;
    profile_applied: string | null;
    router_synced: boolean;
    message: string;
    created_at: string;
};

export type DisconnectionQueueResponse = {
    config: {
        auto_suspend_overdue: boolean;
        grace_period_days: number;
        overdue_suspension_mode: 'disable_secret' | 'switch_profile';
        overdue_suspended_profile_name: string;
        auto_disconnect_time: string;
    };
    summary: {
        ready_count: number;
        held_count: number;
        exempt_count: number;
    };
    items: DisconnectionQueueItem[];
    logs: DisconnectionLogEntry[];
};
