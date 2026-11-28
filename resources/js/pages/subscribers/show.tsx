import { Head, Link, router, setLayoutProps, useForm } from '@inertiajs/react';
import {
    ArrowLeft,
    Ban,
    Banknote,
    Cpu,
    ExternalLink,
    FilePlus2,
    MapPin,
    Pencil,
    Play,
    PlusCircle,
    PowerOff,
    Printer,
    Receipt,
    RefreshCw,
    Router as RouterIcon,
    ShieldCheck,
    Trash2,
    Wifi,
    WifiOff,
    Zap,
} from 'lucide-react';
import type { FormEvent } from 'react';
import { useMemo, useState } from 'react';
import {
    AddInvoiceItemDialog,
    CreateManualInvoiceDialog,
    InvoiceStatusBadge,
    RecordPaymentDialog,
    TransactionStatusBadge,
} from '@/components/billing/billing-dialogs';
import {
    BillingTypeBadge,
    SubscriberStatusBadge,
    SyncStatusBadge,
} from '@/components/subscribers/subscriber-badges';
import type { SubscriberSheetMode } from '@/components/subscribers/subscriber-form-sheet';
import { SubscriberFormSheet } from '@/components/subscribers/subscriber-form-sheet';
import {
    DeleteSubscriberDialog,
    SuspendSubscriberDialog,
} from '@/components/subscribers/subscriber-lifecycle-dialogs';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { dashboard } from '@/routes';
import { print as printInvoice } from '@/routes/billing';
import {
    disconnect,
    disconnectionControls,
    index as subscribersIndex,
    kickSession,
    reconnect,
    show as subscriberShow,
    sync as subscriberSync,
} from '@/routes/subscribers';
import { receipt as printReceipt } from '@/routes/transactions';
import type {
    BillingSubscriberOption,
    InvoiceItemTypeOption,
    InvoiceRecord,
    PaymentMethodOption,
    TransactionRecord,
} from '@/types/billing';
import type {
    InternetPlanOption,
    SingleLiveSessionPayload,
    SubscriberConfig,
    SubscriberRecord,
    SubscriberRouterOption,
} from '@/types/subscribers';
import { formatCurrency, formatOrdinalDay } from '@/types/subscribers';

type Props = {
    subscriber: SubscriberRecord;
    invoices: InvoiceRecord[];
    transactions: TransactionRecord[];
    paymentMethods: PaymentMethodOption[];
    itemTypes: InvoiceItemTypeOption[];
    routers: SubscriberRouterOption[];
    plans: InternetPlanOption[];
    subscriberConfig: SubscriberConfig;
    liveSession?: SingleLiveSessionPayload;
};

export default function SubscriberShowPage({
    subscriber,
    invoices,
    transactions,
    paymentMethods,
    itemTypes,
    routers,
    plans,
    subscriberConfig,
    liveSession,
}: Props) {
    setLayoutProps({
        breadcrumbs: [
            { title: 'Dashboard', href: dashboard() },
            { title: 'Subscribers', href: subscribersIndex() },
            {
                title: `${subscriber.account_number} · ${subscriber.display_name}`,
                href: subscriberShow(subscriber.id),
            },
        ],
    });

    const [activeTab, setActiveTab] = useState<'overview' | 'billing' | 'ftth'>(
        'overview',
    );
    const [sheetOpen, setSheetOpen] = useState(false);
    const [sheetMode, setSheetMode] = useState<SubscriberSheetMode>('edit');
    const [suspendOpen, setSuspendOpen] = useState(false);
    const [deleteOpen, setDeleteOpen] = useState(false);
    const [retryingSync, setRetryingSync] = useState(false);
    const [refreshingSession, setRefreshingSession] = useState(false);
    const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
    const [paymentTargetInvoice, setPaymentTargetInvoice] =
        useState<InvoiceRecord | null>(null);
    const [manualInvoiceOpen, setManualInvoiceOpen] = useState(false);
    const [adjustInvoice, setAdjustInvoice] = useState<InvoiceRecord | null>(
        null,
    );

    const disconnectionForm = useForm({
        exempt_from_auto_disconnection:
            subscriber.exempt_from_auto_disconnection,
        promise_to_pay_until: subscriber.promise_to_pay_until ?? '',
        promise_to_pay_note: subscriber.promise_to_pay_note ?? '',
    });

    const handleSaveDisconnectionControls = (event: FormEvent) => {
        event.preventDefault();
        disconnectionForm.post(disconnectionControls.url(subscriber.id), {
            preserveScroll: true,
        });
    };

    const billingSubscriberOptions = useMemo<BillingSubscriberOption[]>(() => {
        const openInvoices = invoices
            .filter(
                (inv) =>
                    inv.status !== 'paid' &&
                    inv.status !== 'void' &&
                    inv.balance_due > 0,
            )
            .map((inv) => ({
                id: inv.id,
                invoice_number: inv.invoice_number,
                due_date: inv.due_date,
                balance_due: inv.balance_due,
                status: inv.status,
            }));

        return [
            {
                id: subscriber.id,
                account_number: subscriber.account_number,
                display_name: subscriber.display_name,
                pppoe_username: subscriber.pppoe_username,
                current_balance: subscriber.current_balance,
                credit_balance: subscriber.credit_balance,
                open_invoices: openInvoices,
            },
        ];
    }, [invoices, subscriber]);

    const handleRetrySync = () => {
        setRetryingSync(true);
        router.post(
            subscriberSync.url(subscriber.id),
            {},
            {
                preserveScroll: true,
                onFinish: () => setRetryingSync(false),
            },
        );
    };

    const handleRefreshSession = () => {
        setRefreshingSession(true);
        router.reload({
            only: ['liveSession'],
            onFinish: () => setRefreshingSession(false),
        });
    };

    const handleKickSession = () => {
        router.post(
            kickSession.url(subscriber.id),
            {},
            {
                preserveScroll: true,
                onSuccess: () => router.reload({ only: ['liveSession'] }),
            },
        );
    };

    const mapsUrl =
        subscriber.latitude !== null && subscriber.longitude !== null
            ? `https://www.google.com/maps?q=${subscriber.latitude},${subscriber.longitude}`
            : null;

    return (
        <>
            <Head
                title={`${subscriber.display_name} (${subscriber.account_number})`}
            />

            <div className="flex h-full flex-1 flex-col gap-6 p-6">
                {/* Back Link & Profile Header */}
                <div className="space-y-4">
                    <Link
                        href={subscribersIndex()}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
                    >
                        <ArrowLeft className="size-3.5" />
                        Back to Subscribers
                    </Link>

                    <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border bg-card p-5">
                        <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2.5">
                                <h1 className="text-xl font-semibold">
                                    {subscriber.display_name}
                                </h1>
                                <span className="rounded bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground">
                                    {subscriber.account_number}
                                </span>
                                <SubscriberStatusBadge
                                    status={subscriber.status}
                                />
                                <BillingTypeBadge
                                    billingType={subscriber.billing_type}
                                />
                            </div>

                            <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                                <span>
                                    PPPoE:{' '}
                                    <code className="font-mono font-semibold text-foreground">
                                        {subscriber.pppoe_username}
                                    </code>
                                </span>
                                <span>
                                    Router:{' '}
                                    <strong className="text-foreground">
                                        {subscriber.router?.name ??
                                            'Unassigned'}
                                    </strong>
                                </span>
                                <SyncStatusBadge
                                    syncStatus={subscriber.sync_status}
                                    errorMessage={subscriber.last_sync_error}
                                    onRetry={handleRetrySync}
                                    retrying={retryingSync}
                                />
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            {subscriber.status === 'pending_onboarding' ? (
                                <Button
                                    type="button"
                                    size="sm"
                                    onClick={() => {
                                        setSheetMode('onboard');
                                        setSheetOpen(true);
                                    }}
                                >
                                    Complete Onboarding
                                </Button>
                            ) : (
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => {
                                        setSheetMode('edit');
                                        setSheetOpen(true);
                                    }}
                                    className="gap-1.5"
                                >
                                    <Pencil className="size-3.5" />
                                    Edit
                                </Button>
                            )}

                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={handleKickSession}
                                className="gap-1.5"
                            >
                                <Zap className="size-3.5 text-amber-600" />
                                Kick Session
                            </Button>

                            {subscriber.status === 'suspended' ||
                            subscriber.status === 'disconnected' ? (
                                <Button
                                    type="button"
                                    size="sm"
                                    onClick={() =>
                                        router.post(
                                            reconnect.url(subscriber.id),
                                            {},
                                            { preserveScroll: true },
                                        )
                                    }
                                    className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
                                >
                                    <Play className="size-3.5" />
                                    Reconnect
                                </Button>
                            ) : (
                                subscriber.status === 'active' && (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => setSuspendOpen(true)}
                                        className="gap-1.5 text-rose-600 hover:text-rose-700"
                                    >
                                        <Ban className="size-3.5" />
                                        Suspend
                                    </Button>
                                )
                            )}

                            {subscriber.status !== 'disconnected' && (
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() =>
                                        router.post(
                                            disconnect.url(subscriber.id),
                                            {},
                                            { preserveScroll: true },
                                        )
                                    }
                                    className="gap-1.5"
                                >
                                    <PowerOff className="size-3.5" />
                                    Disconnect
                                </Button>
                            )}

                            <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => setDeleteOpen(true)}
                                className="size-8 text-rose-600 hover:text-rose-700"
                                title="Archive / Delete Subscriber"
                            >
                                <Trash2 className="size-4" />
                            </Button>
                        </div>
                    </div>
                </div>

                {/* Profile Tabs */}
                <div className="flex flex-wrap gap-1.5 border-b pb-2.5">
                    {(
                        [
                            ['overview', 'Overview & Live Session', RouterIcon],
                            ['billing', 'Billing & Ledger', Receipt],
                            ['ftth', 'FTTH Equipment & Location', Cpu],
                        ] as const
                    ).map(([key, label, Icon]) => (
                        <Button
                            key={key}
                            type="button"
                            size="sm"
                            variant={activeTab === key ? 'secondary' : 'ghost'}
                            onClick={() => setActiveTab(key)}
                            className={cn(
                                'h-8 gap-1.5 text-xs',
                                activeTab === key &&
                                    'bg-[#edf3ff] font-medium text-[#1d63ed] hover:bg-[#e1ecff] dark:bg-blue-950/50 dark:text-blue-400',
                            )}
                        >
                            <Icon className="size-3.5" />
                            {label}
                        </Button>
                    ))}
                </div>

                {activeTab === 'overview' && (
                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                        {/* Live PPPoE Telemetry Card */}
                        <Card>
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
                                <div>
                                    <CardTitle className="text-base">
                                        Live PPPoE Session
                                    </CardTitle>
                                    <CardDescription>
                                        Real-time <code>/ppp/active</code>{' '}
                                        telemetry
                                    </CardDescription>
                                </div>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    onClick={handleRefreshSession}
                                    disabled={refreshingSession}
                                    className="size-8"
                                >
                                    <RefreshCw
                                        className={cn(
                                            'size-4',
                                            refreshingSession && 'animate-spin',
                                        )}
                                    />
                                </Button>
                            </CardHeader>
                            <CardContent>
                                {liveSession === undefined ? (
                                    <div className="animate-pulse space-y-3">
                                        <div className="h-6 w-32 rounded bg-slate-200 dark:bg-slate-800" />
                                        <div className="h-4 w-full rounded bg-slate-100 dark:bg-slate-800/70" />
                                        <div className="h-4 w-2/3 rounded bg-slate-100 dark:bg-slate-800/70" />
                                    </div>
                                ) : liveSession.router_error ? (
                                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                                        Router unreachable:{' '}
                                        {liveSession.router_error}
                                    </div>
                                ) : liveSession.online ? (
                                    <div className="space-y-3">
                                        <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
                                            <Wifi className="size-5" />
                                            <span className="font-semibold">
                                                Connected &amp; Online
                                            </span>
                                        </div>
                                        <dl className="grid grid-cols-2 gap-2 text-xs">
                                            <div className="rounded-md bg-muted/50 p-2.5">
                                                <dt className="text-muted-foreground">
                                                    Assigned IP
                                                </dt>
                                                <dd className="mt-0.5 font-mono font-medium">
                                                    {liveSession.address || '—'}
                                                </dd>
                                            </div>
                                            <div className="rounded-md bg-muted/50 p-2.5">
                                                <dt className="text-muted-foreground">
                                                    Session Uptime
                                                </dt>
                                                <dd className="mt-0.5 font-mono font-medium">
                                                    {liveSession.uptime || '0s'}
                                                </dd>
                                            </div>
                                            <div className="col-span-2 rounded-md bg-muted/50 p-2.5">
                                                <dt className="text-muted-foreground">
                                                    Caller-ID (MAC)
                                                </dt>
                                                <dd className="mt-0.5 font-mono font-medium">
                                                    {liveSession.caller_id ||
                                                        '—'}
                                                </dd>
                                            </div>
                                        </dl>
                                    </div>
                                ) : (
                                    <div className="flex items-center gap-2.5 rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                                        <WifiOff className="size-5" />
                                        <span>
                                            No active PPPoE session on{' '}
                                            {subscriber.router?.name ??
                                                'router'}
                                            .
                                        </span>
                                    </div>
                                )}
                            </CardContent>
                        </Card>

                        {/* Customer & Contact Details */}
                        <Card className="lg:col-span-2">
                            <CardHeader>
                                <CardTitle className="text-base">
                                    Customer &amp; PPPoE Configuration
                                </CardTitle>
                                <CardDescription>
                                    Contact information and RouterOS secret
                                    assignment
                                </CardDescription>
                            </CardHeader>
                            <CardContent>
                                <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
                                    <div>
                                        <dt className="text-xs text-muted-foreground">
                                            Full Name
                                        </dt>
                                        <dd className="mt-0.5 font-medium">
                                            {subscriber.full_name || '—'}
                                        </dd>
                                    </div>
                                    <div>
                                        <dt className="text-xs text-muted-foreground">
                                            Mobile Number
                                        </dt>
                                        <dd className="mt-0.5 font-medium">
                                            {subscriber.phone || '—'}
                                        </dd>
                                    </div>
                                    <div>
                                        <dt className="text-xs text-muted-foreground">
                                            Email Address
                                        </dt>
                                        <dd className="mt-0.5">
                                            {subscriber.email || '—'}
                                        </dd>
                                    </div>
                                    <div>
                                        <dt className="text-xs text-muted-foreground">
                                            Messenger / FB
                                        </dt>
                                        <dd className="mt-0.5">
                                            {subscriber.messenger_link || '—'}
                                        </dd>
                                    </div>
                                    <div>
                                        <dt className="text-xs text-muted-foreground">
                                            Service Address
                                        </dt>
                                        <dd className="mt-0.5">
                                            {subscriber.formatted_address ||
                                                '—'}
                                        </dd>
                                    </div>
                                    <div>
                                        <dt className="text-xs text-muted-foreground">
                                            Pinned Remote IP
                                        </dt>
                                        <dd className="mt-0.5 font-mono text-xs">
                                            {subscriber.static_remote_address ||
                                                'Dynamic Pool'}
                                        </dd>
                                    </div>
                                    {subscriber.status === 'suspended' && (
                                        <div className="col-span-full rounded-lg border border-rose-200 bg-rose-50/70 p-3 text-xs dark:border-rose-900/60 dark:bg-rose-950/30">
                                            <strong className="text-rose-700 dark:text-rose-300">
                                                Suspended:
                                            </strong>{' '}
                                            {subscriber.suspension_mode ===
                                            'switch_profile'
                                                ? `Switched to PPP profile "${subscriber.suspended_profile_name}"`
                                                : 'PPPoE secret disabled (disabled=yes)'}
                                            {subscriber.suspended_reason
                                                ? ` — ${subscriber.suspended_reason}`
                                                : ''}
                                        </div>
                                    )}
                                </dl>
                            </CardContent>
                        </Card>
                    </div>
                )}

                {activeTab === 'billing' && (
                    <div className="space-y-6">
                        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                            <Card>
                                <CardHeader>
                                    <CardTitle className="text-base">
                                        Subscription &amp; Billing Terms
                                    </CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-3 text-sm">
                                    <div className="flex justify-between border-b pb-2">
                                        <span className="text-muted-foreground">
                                            Internet Plan
                                        </span>
                                        <span className="font-medium">
                                            {subscriber.internet_plan?.name ??
                                                'Unassigned'}
                                        </span>
                                    </div>
                                    <div className="flex justify-between border-b pb-2">
                                        <span className="text-muted-foreground">
                                            Effective Monthly Rate
                                        </span>
                                        <span className="font-semibold">
                                            {subscriber.billing_type ===
                                            'complimentary'
                                                ? 'FREE (Employee / Complimentary)'
                                                : formatCurrency(
                                                      subscriber.effective_monthly_fee,
                                                      subscriberConfig.currency_code,
                                                  )}
                                        </span>
                                    </div>
                                    <div className="flex justify-between border-b pb-2">
                                        <span className="text-muted-foreground">
                                            Monthly Billing Day
                                        </span>
                                        <span>
                                            {subscriber.billing_type ===
                                            'complimentary'
                                                ? 'Skipped'
                                                : formatOrdinalDay(
                                                      subscriber.billing_day,
                                                  )}
                                        </span>
                                    </div>
                                    <div className="flex justify-between border-b pb-2">
                                        <span className="text-muted-foreground">
                                            Installation Date
                                        </span>
                                        <span>
                                            {subscriber.installation_date ??
                                                '—'}
                                        </span>
                                    </div>
                                    <div className="flex justify-between border-b pb-2">
                                        <span className="text-muted-foreground">
                                            Current Balance
                                        </span>
                                        <span
                                            className={cn(
                                                'font-semibold',
                                                subscriber.current_balance > 0
                                                    ? 'text-rose-600 dark:text-rose-400'
                                                    : 'text-emerald-600 dark:text-emerald-400',
                                            )}
                                        >
                                            {formatCurrency(
                                                subscriber.current_balance,
                                                subscriberConfig.currency_code,
                                            )}
                                        </span>
                                    </div>
                                    <div className="flex justify-between pt-1">
                                        <span className="text-muted-foreground">
                                            Wallet Credit Balance
                                        </span>
                                        <span className="font-semibold text-blue-600 dark:text-blue-400">
                                            {formatCurrency(
                                                subscriber.credit_balance,
                                                subscriberConfig.currency_code,
                                            )}
                                        </span>
                                    </div>

                                    <form
                                        onSubmit={
                                            handleSaveDisconnectionControls
                                        }
                                        className="mt-4 space-y-3 border-t pt-4"
                                    >
                                        <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                                            <ShieldCheck className="size-3.5 text-blue-600" />
                                            Auto-Disconnection Controls
                                        </div>

                                        <label
                                            htmlFor="sub-vip-exempt"
                                            className="flex cursor-pointer items-start gap-2 text-xs"
                                        >
                                            <Checkbox
                                                id="sub-vip-exempt"
                                                checked={
                                                    disconnectionForm.data
                                                        .exempt_from_auto_disconnection
                                                }
                                                onCheckedChange={(checked) =>
                                                    disconnectionForm.setData(
                                                        'exempt_from_auto_disconnection',
                                                        checked === true,
                                                    )
                                                }
                                                className="mt-0.5"
                                            />
                                            <span>
                                                <strong className="block text-foreground">
                                                    Exempt from Auto-Disconnect
                                                </strong>
                                                <span className="text-muted-foreground">
                                                    Never auto-switch this VIP /
                                                    LGU account to{' '}
                                                    {subscriberConfig.default_disconnection_profile ??
                                                        'PaymentDisconnection'}
                                                    .
                                                </span>
                                            </span>
                                        </label>

                                        <div className="grid gap-1.5">
                                            <Label
                                                htmlFor="sub-ptp-date"
                                                className="text-xs"
                                            >
                                                Promise-to-Pay Hold Until
                                            </Label>
                                            <Input
                                                id="sub-ptp-date"
                                                type="date"
                                                value={
                                                    disconnectionForm.data
                                                        .promise_to_pay_until
                                                }
                                                onChange={(e) =>
                                                    disconnectionForm.setData(
                                                        'promise_to_pay_until',
                                                        e.target.value,
                                                    )
                                                }
                                                className="h-8 text-xs"
                                            />
                                        </div>

                                        <div className="grid gap-1.5">
                                            <Label
                                                htmlFor="sub-ptp-note"
                                                className="text-xs"
                                            >
                                                Promise-to-Pay Note
                                            </Label>
                                            <Input
                                                id="sub-ptp-note"
                                                value={
                                                    disconnectionForm.data
                                                        .promise_to_pay_note
                                                }
                                                onChange={(e) =>
                                                    disconnectionForm.setData(
                                                        'promise_to_pay_note',
                                                        e.target.value,
                                                    )
                                                }
                                                placeholder="e.g. Promised to pay on payday"
                                                className="h-8 text-xs"
                                            />
                                        </div>

                                        <div className="flex items-center justify-between gap-2 pt-1">
                                            {disconnectionForm.data
                                                .promise_to_pay_until && (
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="sm"
                                                    onClick={() => {
                                                        disconnectionForm.setData(
                                                            'promise_to_pay_until',
                                                            '',
                                                        );
                                                        disconnectionForm.setData(
                                                            'promise_to_pay_note',
                                                            '',
                                                        );
                                                    }}
                                                    className="h-7 px-2 text-xs text-muted-foreground"
                                                >
                                                    Clear Hold
                                                </Button>
                                            )}
                                            <Button
                                                type="submit"
                                                size="sm"
                                                variant="outline"
                                                disabled={
                                                    disconnectionForm.processing
                                                }
                                                className="ml-auto h-7 text-xs"
                                            >
                                                {disconnectionForm.processing
                                                    ? 'Saving...'
                                                    : 'Save Controls'}
                                            </Button>
                                        </div>
                                    </form>
                                </CardContent>
                            </Card>

                            <Card className="lg:col-span-2">
                                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
                                    <div>
                                        <CardTitle className="text-base">
                                            Statements of Account
                                        </CardTitle>
                                        <CardDescription>
                                            Monthly and one-off SOAs for{' '}
                                            {subscriber.account_number}
                                        </CardDescription>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            onClick={() =>
                                                setManualInvoiceOpen(true)
                                            }
                                            className="h-8 gap-1.5 text-xs"
                                        >
                                            <FilePlus2 className="size-3.5" />
                                            Create SOA
                                        </Button>
                                        <Button
                                            type="button"
                                            size="sm"
                                            onClick={() => {
                                                setPaymentTargetInvoice(null);
                                                setPaymentDialogOpen(true);
                                            }}
                                            className="h-8 gap-1.5 text-xs"
                                        >
                                            <Banknote className="size-3.5" />
                                            Record Payment
                                        </Button>
                                    </div>
                                </CardHeader>
                                <CardContent>
                                    {invoices.length === 0 ? (
                                        <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
                                            No statements of account generated
                                            yet for this subscriber.
                                        </div>
                                    ) : (
                                        <div className="overflow-x-auto">
                                            <table className="w-full text-left text-xs">
                                                <thead className="border-b text-[11px] text-muted-foreground uppercase">
                                                    <tr>
                                                        <th className="py-2 pr-3 font-medium">
                                                            SOA #
                                                        </th>
                                                        <th className="py-2 pr-3 font-medium">
                                                            Period
                                                        </th>
                                                        <th className="py-2 pr-3 font-medium">
                                                            Due Date
                                                        </th>
                                                        <th className="py-2 pr-3 text-right font-medium">
                                                            Total
                                                        </th>
                                                        <th className="py-2 pr-3 text-right font-medium">
                                                            Balance
                                                        </th>
                                                        <th className="py-2 pr-3 font-medium">
                                                            Status
                                                        </th>
                                                        <th className="py-2 text-right font-medium">
                                                            Actions
                                                        </th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y">
                                                    {invoices.map((inv) => {
                                                        const isOpen =
                                                            inv.status !==
                                                                'paid' &&
                                                            inv.status !==
                                                                'void' &&
                                                            inv.balance_due > 0;

                                                        return (
                                                            <tr
                                                                key={inv.id}
                                                                className="hover:bg-muted/30"
                                                            >
                                                                <td className="py-2.5 pr-3 font-mono font-medium">
                                                                    {
                                                                        inv.invoice_number
                                                                    }
                                                                </td>
                                                                <td className="py-2.5 pr-3 text-muted-foreground">
                                                                    {inv.billing_period_start &&
                                                                    inv.billing_period_end
                                                                        ? `${inv.billing_period_start} – ${inv.billing_period_end}`
                                                                        : 'One-off'}
                                                                </td>
                                                                <td className="py-2.5 pr-3">
                                                                    {inv.due_date ??
                                                                        '—'}
                                                                </td>
                                                                <td className="py-2.5 pr-3 text-right font-mono">
                                                                    {formatCurrency(
                                                                        inv.total_amount,
                                                                        subscriberConfig.currency_code,
                                                                    )}
                                                                </td>
                                                                <td className="py-2.5 pr-3 text-right font-mono font-medium">
                                                                    {formatCurrency(
                                                                        inv.balance_due,
                                                                        subscriberConfig.currency_code,
                                                                    )}
                                                                </td>
                                                                <td className="py-2.5 pr-3">
                                                                    <InvoiceStatusBadge
                                                                        status={
                                                                            inv.status
                                                                        }
                                                                    />
                                                                </td>
                                                                <td className="py-2.5 text-right">
                                                                    <div className="inline-flex items-center justify-end gap-1">
                                                                        {isOpen && (
                                                                            <>
                                                                                <Button
                                                                                    type="button"
                                                                                    size="sm"
                                                                                    variant="outline"
                                                                                    onClick={() => {
                                                                                        setPaymentTargetInvoice(
                                                                                            inv,
                                                                                        );
                                                                                        setPaymentDialogOpen(
                                                                                            true,
                                                                                        );
                                                                                    }}
                                                                                    className="h-7 px-2 text-xs"
                                                                                >
                                                                                    Pay
                                                                                </Button>
                                                                                <Button
                                                                                    type="button"
                                                                                    size="icon"
                                                                                    variant="ghost"
                                                                                    title="Add Rebate / Adjustment"
                                                                                    onClick={() =>
                                                                                        setAdjustInvoice(
                                                                                            inv,
                                                                                        )
                                                                                    }
                                                                                    className="size-7"
                                                                                >
                                                                                    <PlusCircle className="size-3.5" />
                                                                                </Button>
                                                                            </>
                                                                        )}
                                                                        <a
                                                                            href={printInvoice.url(
                                                                                inv.id,
                                                                            )}
                                                                            target="_blank"
                                                                            rel="noopener noreferrer"
                                                                            title="Print A4 SOA"
                                                                            className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
                                                                        >
                                                                            <Printer className="size-3.5" />
                                                                        </a>
                                                                    </div>
                                                                </td>
                                                            </tr>
                                                        );
                                                    })}
                                                </tbody>
                                            </table>
                                        </div>
                                    )}
                                </CardContent>
                            </Card>
                        </div>

                        <Card>
                            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
                                <div>
                                    <CardTitle className="text-base">
                                        Payment History
                                    </CardTitle>
                                    <CardDescription>
                                        Recorded cashier and online receipts for{' '}
                                        {subscriber.account_number}
                                    </CardDescription>
                                </div>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => {
                                        setPaymentTargetInvoice(null);
                                        setPaymentDialogOpen(true);
                                    }}
                                    className="h-8 gap-1.5 text-xs"
                                >
                                    <Banknote className="size-3.5" />
                                    Record Payment
                                </Button>
                            </CardHeader>
                            <CardContent>
                                {transactions.length === 0 ? (
                                    <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
                                        No payment transactions recorded yet.
                                    </div>
                                ) : (
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left text-xs">
                                            <thead className="border-b text-[11px] text-muted-foreground uppercase">
                                                <tr>
                                                    <th className="py-2 pr-3 font-medium">
                                                        Receipt #
                                                    </th>
                                                    <th className="py-2 pr-3 font-medium">
                                                        Date
                                                    </th>
                                                    <th className="py-2 pr-3 font-medium">
                                                        Method
                                                    </th>
                                                    <th className="py-2 pr-3 font-medium">
                                                        Applied To
                                                    </th>
                                                    <th className="py-2 pr-3 text-right font-medium">
                                                        Amount
                                                    </th>
                                                    <th className="py-2 pr-3 font-medium">
                                                        Status
                                                    </th>
                                                    <th className="py-2 text-right font-medium">
                                                        Receipt
                                                    </th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y">
                                                {transactions.map((txn) => (
                                                    <tr
                                                        key={txn.id}
                                                        className="hover:bg-muted/30"
                                                    >
                                                        <td className="py-2.5 pr-3 font-mono font-medium">
                                                            {txn.receipt_number}
                                                        </td>
                                                        <td className="py-2.5 pr-3 text-muted-foreground">
                                                            {txn.paid_at_formatted ||
                                                                '—'}
                                                        </td>
                                                        <td className="py-2.5 pr-3">
                                                            <div>
                                                                {
                                                                    txn.payment_method_label
                                                                }
                                                            </div>
                                                            {txn.reference_number && (
                                                                <div className="font-mono text-[11px] text-muted-foreground">
                                                                    Ref:{' '}
                                                                    {
                                                                        txn.reference_number
                                                                    }
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td className="py-2.5 pr-3 font-mono text-muted-foreground">
                                                            {txn.invoice_number ??
                                                                'Advance Wallet'}
                                                            {txn.credited_to_wallet_amount >
                                                                0 && (
                                                                <div className="text-[11px] text-blue-600 dark:text-blue-400">
                                                                    +
                                                                    {formatCurrency(
                                                                        txn.credited_to_wallet_amount,
                                                                        subscriberConfig.currency_code,
                                                                    )}{' '}
                                                                    wallet
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td className="py-2.5 pr-3 text-right font-mono font-medium">
                                                            {formatCurrency(
                                                                txn.amount,
                                                                subscriberConfig.currency_code,
                                                            )}
                                                        </td>
                                                        <td className="py-2.5 pr-3">
                                                            <TransactionStatusBadge
                                                                status={
                                                                    txn.status
                                                                }
                                                            />
                                                        </td>
                                                        <td className="py-2.5 text-right">
                                                            <a
                                                                href={printReceipt.url(
                                                                    txn.id,
                                                                )}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                title="Print Official Receipt"
                                                                className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
                                                            >
                                                                <Printer className="size-3.5" />
                                                            </a>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    </div>
                )}

                {activeTab === 'ftth' && (
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">
                                FTTH Equipment &amp; Coordinates
                            </CardTitle>
                            <CardDescription>
                                Last-mile ONU/modem identifiers, NAP port
                                assignment, and GPS pin
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
                                <div className="rounded-lg border p-3">
                                    <dt className="text-xs text-muted-foreground">
                                        ONU / Modem Serial
                                    </dt>
                                    <dd className="mt-1 font-mono font-medium">
                                        {subscriber.onu_serial || '—'}
                                    </dd>
                                </div>
                                <div className="rounded-lg border p-3">
                                    <dt className="text-xs text-muted-foreground">
                                        MAC / Caller-ID
                                    </dt>
                                    <dd className="mt-1 font-mono font-medium">
                                        {subscriber.mac_address || '—'}
                                    </dd>
                                </div>
                                <div className="rounded-lg border p-3">
                                    <dt className="text-xs text-muted-foreground">
                                        NAP Box &amp; Port
                                    </dt>
                                    <dd className="mt-1 font-medium">
                                        {subscriber.nap_box_code
                                            ? `${subscriber.nap_box_code}${subscriber.nap_port ? ` · Port ${subscriber.nap_port}` : ''}`
                                            : '—'}
                                    </dd>
                                </div>
                                <div className="rounded-lg border p-3">
                                    <dt className="text-xs text-muted-foreground">
                                        GPS Coordinates
                                    </dt>
                                    <dd className="mt-1 flex items-center gap-2 font-mono text-xs">
                                        {mapsUrl ? (
                                            <a
                                                href={mapsUrl}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1 text-blue-600 hover:underline dark:text-blue-400"
                                            >
                                                <MapPin className="size-3.5" />
                                                {subscriber.latitude},{' '}
                                                {subscriber.longitude}
                                                <ExternalLink className="size-3" />
                                            </a>
                                        ) : (
                                            '—'
                                        )}
                                    </dd>
                                </div>
                                <div className="rounded-lg border p-3 sm:col-span-2">
                                    <dt className="text-xs text-muted-foreground">
                                        Landmark
                                    </dt>
                                    <dd className="mt-1">
                                        {subscriber.landmark || '—'}
                                    </dd>
                                </div>
                                <div className="rounded-lg border p-3 sm:col-span-2">
                                    <dt className="text-xs text-muted-foreground">
                                        Router Comment / Notes
                                    </dt>
                                    <dd className="mt-1">
                                        {subscriber.notes || '—'}
                                    </dd>
                                </div>
                            </dl>
                        </CardContent>
                    </Card>
                )}
            </div>

            <SubscriberFormSheet
                open={sheetOpen}
                onOpenChange={setSheetOpen}
                mode={sheetMode}
                subscriber={subscriber}
                routers={routers}
                plans={plans}
                config={subscriberConfig}
            />

            <SuspendSubscriberDialog
                subscriber={subscriber}
                open={suspendOpen}
                onOpenChange={setSuspendOpen}
                defaultMode={subscriberConfig.default_suspension_mode}
                defaultProfile={subscriberConfig.default_disconnection_profile}
            />

            <DeleteSubscriberDialog
                subscriber={subscriber}
                open={deleteOpen}
                onOpenChange={setDeleteOpen}
            />

            <RecordPaymentDialog
                open={paymentDialogOpen}
                onOpenChange={setPaymentDialogOpen}
                subscribers={billingSubscriberOptions}
                paymentMethods={paymentMethods}
                currencyCode={subscriberConfig.currency_code}
                presetSubscriberId={subscriber.id}
                presetInvoice={paymentTargetInvoice}
            />

            <CreateManualInvoiceDialog
                open={manualInvoiceOpen}
                onOpenChange={setManualInvoiceOpen}
                subscribers={billingSubscriberOptions}
                itemTypes={itemTypes}
                currencyCode={subscriberConfig.currency_code}
                presetSubscriberId={subscriber.id}
            />

            <AddInvoiceItemDialog
                invoice={adjustInvoice}
                itemTypes={itemTypes}
                currencyCode={subscriberConfig.currency_code}
                open={adjustInvoice !== null}
                onOpenChange={(open) => {
                    if (!open) {
                        setAdjustInvoice(null);
                    }
                }}
            />
        </>
    );
}
