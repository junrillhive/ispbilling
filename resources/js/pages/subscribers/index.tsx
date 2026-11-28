import { Head, Link, router, usePoll } from '@inertiajs/react';
import {
    Ban,
    Clock,
    DownloadCloud,
    Eye,
    Gift,
    MoreHorizontal,
    Pencil,
    Play,
    Plus,
    PowerOff,
    Radio,
    RefreshCw,
    Router as RouterIcon,
    Search,
    Trash2,
    UserCheck,
    Users,
    Wifi,
    Zap,
} from 'lucide-react';
import type { FormEvent } from 'react';
import { useState } from 'react';
import Heading from '@/components/heading';
import { MikrotikImportDialog } from '@/components/subscribers/mikrotik-import-dialog';
import {
    BillingTypeBadge,
    LiveSessionCell,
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
import { Card, CardContent } from '@/components/ui/card';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { dashboard } from '@/routes';
import { edit as settingsEdit } from '@/routes/settings';
import {
    disconnect,
    index as subscribersIndex,
    kickSession,
    reconnect,
    show as subscriberShow,
    sync as subscriberSync,
} from '@/routes/subscribers';
import type {
    InternetPlanOption,
    LiveSessionsPayload,
    SubscriberConfig,
    SubscriberCounts,
    SubscriberFilters,
    SubscriberRecord,
    SubscriberRouterOption,
} from '@/types/subscribers';
import { formatCurrency, formatOrdinalDay } from '@/types/subscribers';

type PaginatedSubscribers = {
    data: SubscriberRecord[];
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
    from: number | null;
    to: number | null;
};

type Props = {
    subscribers: PaginatedSubscribers;
    counts: SubscriberCounts;
    filters: SubscriberFilters;
    routers: SubscriberRouterOption[];
    plans: InternetPlanOption[];
    subscriberConfig: SubscriberConfig;
    liveSessions?: LiveSessionsPayload;
};

const filterTabs = [
    { key: 'all', label: 'All Subscribers' },
    { key: 'waiting_list', label: 'Waiting List' },
    { key: 'active', label: 'Active' },
    { key: 'suspended', label: 'Suspended' },
    { key: 'complimentary', label: 'Free / Employee' },
    { key: 'disconnected', label: 'Disconnected' },
    { key: 'ignored', label: 'Ignored' },
] as const;

export default function SubscribersIndexPage({
    subscribers,
    counts,
    filters,
    routers,
    plans,
    subscriberConfig,
    liveSessions,
}: Props) {
    const [searchInput, setSearchInput] = useState(filters.search);
    const [refreshingLive, setRefreshingLive] = useState(false);
    const [autoRefresh, setAutoRefresh] = useState(false);

    const [sheetOpen, setSheetOpen] = useState(false);
    const [sheetMode, setSheetMode] = useState<SubscriberSheetMode>('create');
    const [selectedSubscriber, setSelectedSubscriber] =
        useState<SubscriberRecord | null>(null);

    const [importOpen, setImportOpen] = useState(false);
    const [suspendTarget, setSuspendTarget] = useState<SubscriberRecord | null>(
        null,
    );
    const [deleteTarget, setDeleteTarget] = useState<SubscriberRecord | null>(
        null,
    );
    const [retryingId, setRetryingId] = useState<number | null>(null);

    const { start: startPoll, stop: stopPoll } = usePoll(
        15000,
        { only: ['liveSessions'] },
        { autoStart: false },
    );

    const toggleAutoRefresh = () => {
        if (autoRefresh) {
            stopPoll();
            setAutoRefresh(false);
        } else {
            startPoll();
            setAutoRefresh(true);
        }
    };

    const applyFilters = (next: Partial<SubscriberFilters>) => {
        const merged = {
            tab: next.tab ?? filters.tab,
            search: next.search ?? searchInput,
            router_id:
                next.router_id !== undefined
                    ? next.router_id
                    : filters.router_id,
            plan_id:
                next.plan_id !== undefined ? next.plan_id : filters.plan_id,
        };

        const query: Record<string, string | number> = {};

        if (merged.tab && merged.tab !== 'all') {
            query.tab = merged.tab;
        }
        if (merged.search.trim() !== '') {
            query.search = merged.search.trim();
        }
        if (merged.router_id) {
            query.router_id = merged.router_id;
        }
        if (merged.plan_id) {
            query.plan_id = merged.plan_id;
        }

        router.get(
            subscribersIndex.url({ query }),
            {},
            {
                preserveState: true,
                preserveScroll: true,
                replace: true,
            },
        );
    };

    const handleSearchSubmit = (event: FormEvent) => {
        event.preventDefault();
        applyFilters({ search: searchInput });
    };

    const handleRefreshLiveSessions = () => {
        setRefreshingLive(true);
        router.reload({
            only: ['liveSessions'],
            onFinish: () => setRefreshingLive(false),
        });
    };

    const openCreateSheet = () => {
        setSelectedSubscriber(null);
        setSheetMode('create');
        setSheetOpen(true);
    };

    const openOnboardSheet = (sub: SubscriberRecord) => {
        setSelectedSubscriber(sub);
        setSheetMode('onboard');
        setSheetOpen(true);
    };

    const openEditSheet = (sub: SubscriberRecord) => {
        setSelectedSubscriber(sub);
        setSheetMode('edit');
        setSheetOpen(true);
    };

    const handleRetrySync = (sub: SubscriberRecord) => {
        setRetryingId(sub.id);
        router.post(
            subscriberSync.url(sub.id),
            {},
            {
                preserveScroll: true,
                onFinish: () => setRetryingId(null),
            },
        );
    };

    const handleKickSession = (sub: SubscriberRecord) => {
        router.post(
            kickSession.url(sub.id),
            {},
            {
                preserveScroll: true,
                onSuccess: () => {
                    router.reload({ only: ['liveSessions'] });
                },
            },
        );
    };

    const handleReconnect = (sub: SubscriberRecord) => {
        router.post(
            reconnect.url(sub.id),
            {},
            {
                preserveScroll: true,
            },
        );
    };

    const handleDisconnect = (sub: SubscriberRecord) => {
        router.post(
            disconnect.url(sub.id),
            {},
            {
                preserveScroll: true,
            },
        );
    };

    const tabCount = (key: string): number => {
        switch (key) {
            case 'all':
                return counts.total;
            case 'waiting_list':
                return counts.waiting_list;
            case 'active':
                return counts.active;
            case 'suspended':
                return counts.suspended;
            case 'complimentary':
                return counts.complimentary;
            case 'disconnected':
                return counts.disconnected;
            case 'ignored':
                return counts.ignored;
            default:
                return 0;
        }
    };

    return (
        <>
            <Head title="Subscribers" />

            <div className="flex h-full flex-1 flex-col gap-6 p-6">
                {/* Header & Top Actions */}
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <Heading
                        title="Subscribers"
                        description="Manage PPPoE subscriber accounts, MikroTik router imports, waiting-list onboarding, and live sessions."
                    />

                    <div className="flex flex-wrap items-center gap-2">
                        <Button
                            type="button"
                            variant={autoRefresh ? 'secondary' : 'outline'}
                            size="sm"
                            onClick={toggleAutoRefresh}
                            className="gap-1.5"
                        >
                            <Radio
                                className={cn(
                                    'size-3.5',
                                    autoRefresh &&
                                        'animate-pulse text-emerald-600',
                                )}
                            />
                            {autoRefresh ? 'Live Poll: ON' : 'Live Poll: OFF'}
                        </Button>

                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={handleRefreshLiveSessions}
                            disabled={refreshingLive}
                            className="gap-1.5"
                        >
                            <RefreshCw
                                className={cn(
                                    'size-3.5',
                                    refreshingLive && 'animate-spin',
                                )}
                            />
                            Refresh Sessions
                        </Button>

                        {routers.length > 0 ? (
                            <>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setImportOpen(true)}
                                    className="gap-1.5"
                                >
                                    <DownloadCloud className="size-4 text-blue-600" />
                                    Import from MikroTik
                                </Button>

                                <Button
                                    type="button"
                                    size="sm"
                                    onClick={openCreateSheet}
                                    className="gap-1.5"
                                >
                                    <Plus className="size-4" />
                                    Add Subscriber
                                </Button>
                            </>
                        ) : (
                            <Button size="sm" asChild className="gap-1.5">
                                <Link
                                    href={settingsEdit({
                                        tab: 'mikrotik-config',
                                    })}
                                >
                                    <RouterIcon className="size-4" />
                                    Configure MikroTik Router First
                                </Link>
                            </Button>
                        )}
                    </div>
                </div>

                {/* KPI Cards */}
                <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
                    <Card className="py-4">
                        <CardContent className="flex items-center justify-between px-4 py-0">
                            <div>
                                <p className="text-xs text-muted-foreground">
                                    Total Accounts
                                </p>
                                <p className="mt-1 text-2xl font-semibold tabular-nums">
                                    {counts.total}
                                </p>
                            </div>
                            <Users className="size-5 text-slate-400" />
                        </CardContent>
                    </Card>

                    <Card className="py-4">
                        <CardContent className="flex items-center justify-between px-4 py-0">
                            <div>
                                <p className="text-xs text-muted-foreground">
                                    Active
                                </p>
                                <p className="mt-1 text-2xl font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
                                    {counts.active}
                                </p>
                            </div>
                            <UserCheck className="size-5 text-emerald-500" />
                        </CardContent>
                    </Card>

                    <Card className="py-4">
                        <CardContent className="flex items-center justify-between px-4 py-0">
                            <div>
                                <p className="text-xs text-muted-foreground">
                                    Online Now
                                </p>
                                {liveSessions === undefined ? (
                                    <div className="mt-2 h-6 w-12 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                                ) : (
                                    <p className="mt-1 text-2xl font-semibold text-blue-600 tabular-nums dark:text-blue-400">
                                        {liveSessions.online_count}
                                    </p>
                                )}
                            </div>
                            <Wifi className="size-5 text-blue-500" />
                        </CardContent>
                    </Card>

                    <Card
                        onClick={() => applyFilters({ tab: 'waiting_list' })}
                        className={cn(
                            'cursor-pointer py-4 transition-colors',
                            counts.waiting_list > 0 &&
                                'border-amber-300 bg-amber-50/40 dark:border-amber-900/60 dark:bg-amber-950/20',
                        )}
                    >
                        <CardContent className="flex items-center justify-between px-4 py-0">
                            <div>
                                <p className="text-xs text-muted-foreground">
                                    Waiting List
                                </p>
                                <p className="mt-1 text-2xl font-semibold text-amber-600 tabular-nums dark:text-amber-400">
                                    {counts.waiting_list}
                                </p>
                            </div>
                            <Clock className="size-5 text-amber-500" />
                        </CardContent>
                    </Card>

                    <Card className="py-4">
                        <CardContent className="flex items-center justify-between px-4 py-0">
                            <div>
                                <p className="text-xs text-muted-foreground">
                                    Suspended
                                </p>
                                <p className="mt-1 text-2xl font-semibold text-rose-600 tabular-nums dark:text-rose-400">
                                    {counts.suspended}
                                </p>
                            </div>
                            <Ban className="size-5 text-rose-500" />
                        </CardContent>
                    </Card>

                    <Card className="py-4">
                        <CardContent className="flex items-center justify-between px-4 py-0">
                            <div>
                                <p className="text-xs text-muted-foreground">
                                    Free / Employee
                                </p>
                                <p className="mt-1 text-2xl font-semibold text-violet-600 tabular-nums dark:text-violet-400">
                                    {counts.complimentary}
                                </p>
                            </div>
                            <Gift className="size-5 text-violet-500" />
                        </CardContent>
                    </Card>
                </div>

                {/* Filter Tabs + Search & Dropdowns */}
                <div className="space-y-3">
                    <div className="flex flex-wrap gap-1.5 border-b pb-2.5">
                        {filterTabs.map((tab) => {
                            const active = filters.tab === tab.key;

                            return (
                                <Button
                                    key={tab.key}
                                    type="button"
                                    size="sm"
                                    variant={active ? 'secondary' : 'ghost'}
                                    onClick={() =>
                                        applyFilters({ tab: tab.key })
                                    }
                                    className={cn(
                                        'h-8 gap-2 text-xs',
                                        active &&
                                            'bg-[#edf3ff] font-medium text-[#1d63ed] hover:bg-[#e1ecff] dark:bg-blue-950/50 dark:text-blue-400',
                                    )}
                                >
                                    <span>{tab.label}</span>
                                    <span className="rounded-full bg-black/5 px-1.5 py-0.5 text-[11px] tabular-nums dark:bg-white/10">
                                        {tabCount(tab.key)}
                                    </span>
                                </Button>
                            );
                        })}
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                        <form
                            onSubmit={handleSearchSubmit}
                            className="relative min-w-[260px] flex-1"
                        >
                            <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
                            <Input
                                value={searchInput}
                                onChange={(e) => setSearchInput(e.target.value)}
                                placeholder="Search account #, name, PPPoE username, mobile, barangay, ONU..."
                                className="h-9 pl-9"
                            />
                        </form>

                        <Select
                            value={
                                filters.router_id
                                    ? String(filters.router_id)
                                    : 'all'
                            }
                            onValueChange={(val) =>
                                applyFilters({
                                    router_id:
                                        val === 'all' ? null : Number(val),
                                })
                            }
                        >
                            <SelectTrigger className="h-9 w-48 text-xs">
                                <SelectValue placeholder="All Routers" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All Routers</SelectItem>
                                {routers.map((r) => (
                                    <SelectItem key={r.id} value={String(r.id)}>
                                        {r.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>

                        <Select
                            value={
                                filters.plan_id
                                    ? String(filters.plan_id)
                                    : 'all'
                            }
                            onValueChange={(val) =>
                                applyFilters({
                                    plan_id: val === 'all' ? null : Number(val),
                                })
                            }
                        >
                            <SelectTrigger className="h-9 w-48 text-xs">
                                <SelectValue placeholder="All Plans" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">
                                    All Internet Plans
                                </SelectItem>
                                {plans.map((p) => (
                                    <SelectItem key={p.id} value={String(p.id)}>
                                        {p.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                </div>

                {/* Subscribers Table */}
                <div className="overflow-hidden rounded-xl border bg-card">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead className="border-b bg-muted/40 text-xs font-medium text-muted-foreground">
                                <tr>
                                    <th className="px-4 py-3">Subscriber</th>
                                    <th className="px-4 py-3">
                                        PPPoE &amp; Router
                                    </th>
                                    <th className="px-4 py-3">
                                        Plan &amp; Monthly Fee
                                    </th>
                                    <th className="px-4 py-3">Live Session</th>
                                    <th className="px-4 py-3">Billing Day</th>
                                    <th className="px-4 py-3">
                                        Status &amp; Router Sync
                                    </th>
                                    <th className="px-4 py-3 text-right">
                                        Actions
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {subscribers.data.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={7}
                                            className="px-6 py-12 text-center"
                                        >
                                            <div className="mx-auto flex max-w-md flex-col items-center gap-2">
                                                <Users className="size-8 text-muted-foreground/50" />
                                                <p className="font-medium">
                                                    No subscribers found
                                                </p>
                                                <p className="text-xs text-muted-foreground">
                                                    Import existing{' '}
                                                    <code>/ppp/secret</code>{' '}
                                                    accounts from your MikroTik
                                                    router into the Waiting
                                                    List, or create a subscriber
                                                    manually.
                                                </p>
                                                {routers.length > 0 && (
                                                    <div className="mt-2 flex gap-2">
                                                        <Button
                                                            type="button"
                                                            variant="outline"
                                                            size="sm"
                                                            onClick={() =>
                                                                setImportOpen(
                                                                    true,
                                                                )
                                                            }
                                                        >
                                                            Import from MikroTik
                                                        </Button>
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            onClick={
                                                                openCreateSheet
                                                            }
                                                        >
                                                            Add Subscriber
                                                        </Button>
                                                    </div>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                ) : (
                                    subscribers.data.map((sub) => {
                                        const sessionKey = `${sub.mikrotik_router_id}:${sub.pppoe_username.toLowerCase()}`;
                                        const liveEntry =
                                            liveSessions?.sessions[sessionKey];
                                        const routerError =
                                            liveSessions?.router_errors[
                                                sub.mikrotik_router_id
                                            ];

                                        return (
                                            <tr
                                                key={sub.id}
                                                className="transition-colors hover:bg-muted/30"
                                            >
                                                <td className="px-4 py-3">
                                                    <div className="flex flex-col gap-0.5">
                                                        <div className="flex items-center gap-2">
                                                            <Link
                                                                href={subscriberShow(
                                                                    sub.id,
                                                                )}
                                                                prefetch
                                                                className="font-medium text-foreground hover:text-blue-600 hover:underline dark:hover:text-blue-400"
                                                            >
                                                                {
                                                                    sub.display_name
                                                                }
                                                            </Link>
                                                            <BillingTypeBadge
                                                                billingType={
                                                                    sub.billing_type
                                                                }
                                                            />
                                                        </div>
                                                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                                                            <span className="font-mono">
                                                                {
                                                                    sub.account_number
                                                                }
                                                            </span>
                                                            {sub.phone && (
                                                                <span>
                                                                    ·{' '}
                                                                    {sub.phone}
                                                                </span>
                                                            )}
                                                            {sub.barangay && (
                                                                <span>
                                                                    · Brgy.{' '}
                                                                    {
                                                                        sub.barangay
                                                                    }
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </td>

                                                <td className="px-4 py-3">
                                                    <div className="font-mono text-xs font-medium">
                                                        {sub.pppoe_username}
                                                    </div>
                                                    <div className="text-xs text-muted-foreground">
                                                        {sub.router?.name ??
                                                            'Unassigned'}
                                                    </div>
                                                </td>

                                                <td className="px-4 py-3">
                                                    <div className="text-xs font-medium">
                                                        {sub.internet_plan
                                                            ?.name ?? (
                                                            <span className="text-amber-600 dark:text-amber-400">
                                                                No plan linked
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className="text-xs text-muted-foreground">
                                                        {sub.billing_type ===
                                                        'complimentary'
                                                            ? 'FREE (Complimentary)'
                                                            : formatCurrency(
                                                                  sub.effective_monthly_fee,
                                                                  subscriberConfig.currency_code,
                                                              )}
                                                    </div>
                                                </td>

                                                <td className="px-4 py-3">
                                                    <LiveSessionCell
                                                        loading={
                                                            liveSessions ===
                                                            undefined
                                                        }
                                                        session={liveEntry}
                                                        routerError={
                                                            routerError
                                                        }
                                                    />
                                                </td>

                                                <td className="px-4 py-3 text-xs text-muted-foreground">
                                                    {sub.billing_type ===
                                                    'complimentary'
                                                        ? 'Not billed'
                                                        : formatOrdinalDay(
                                                              sub.billing_day,
                                                          )}
                                                </td>

                                                <td className="px-4 py-3">
                                                    <div className="flex flex-col items-start gap-1">
                                                        <SubscriberStatusBadge
                                                            status={sub.status}
                                                        />
                                                        <SyncStatusBadge
                                                            syncStatus={
                                                                sub.sync_status
                                                            }
                                                            errorMessage={
                                                                sub.last_sync_error
                                                            }
                                                            onRetry={() =>
                                                                handleRetrySync(
                                                                    sub,
                                                                )
                                                            }
                                                            retrying={
                                                                retryingId ===
                                                                sub.id
                                                            }
                                                        />
                                                    </div>
                                                </td>

                                                <td className="px-4 py-3 text-right">
                                                    <div className="inline-flex items-center justify-end gap-1.5">
                                                        {sub.status ===
                                                            'pending_onboarding' && (
                                                            <Button
                                                                type="button"
                                                                size="sm"
                                                                variant="outline"
                                                                onClick={() =>
                                                                    openOnboardSheet(
                                                                        sub,
                                                                    )
                                                                }
                                                                className="h-7 border-amber-300 bg-amber-50 px-2.5 text-xs font-medium text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
                                                            >
                                                                Onboard
                                                            </Button>
                                                        )}

                                                        <DropdownMenu>
                                                            <DropdownMenuTrigger
                                                                asChild
                                                            >
                                                                <Button
                                                                    type="button"
                                                                    variant="ghost"
                                                                    size="icon"
                                                                    className="size-8"
                                                                >
                                                                    <MoreHorizontal className="size-4" />
                                                                    <span className="sr-only">
                                                                        Actions
                                                                    </span>
                                                                </Button>
                                                            </DropdownMenuTrigger>
                                                            <DropdownMenuContent
                                                                align="end"
                                                                className="w-52"
                                                            >
                                                                <DropdownMenuItem
                                                                    asChild
                                                                >
                                                                    <Link
                                                                        href={subscriberShow(
                                                                            sub.id,
                                                                        )}
                                                                    >
                                                                        <Eye className="mr-2 size-4" />
                                                                        View
                                                                        Profile
                                                                    </Link>
                                                                </DropdownMenuItem>

                                                                <DropdownMenuItem
                                                                    onClick={() =>
                                                                        sub.status ===
                                                                        'pending_onboarding'
                                                                            ? openOnboardSheet(
                                                                                  sub,
                                                                              )
                                                                            : openEditSheet(
                                                                                  sub,
                                                                              )
                                                                    }
                                                                >
                                                                    <Pencil className="mr-2 size-4" />
                                                                    {sub.status ===
                                                                    'pending_onboarding'
                                                                        ? 'Complete Onboarding'
                                                                        : 'Edit Subscriber'}
                                                                </DropdownMenuItem>

                                                                <DropdownMenuItem
                                                                    onClick={() =>
                                                                        handleRetrySync(
                                                                            sub,
                                                                        )
                                                                    }
                                                                >
                                                                    <RefreshCw className="mr-2 size-4" />
                                                                    Sync PPPoE
                                                                    Secret
                                                                </DropdownMenuItem>

                                                                <DropdownMenuItem
                                                                    onClick={() =>
                                                                        handleKickSession(
                                                                            sub,
                                                                        )
                                                                    }
                                                                >
                                                                    <Zap className="mr-2 size-4" />
                                                                    Kick Active
                                                                    Session
                                                                </DropdownMenuItem>

                                                                <DropdownMenuSeparator />

                                                                {sub.status ===
                                                                    'suspended' ||
                                                                sub.status ===
                                                                    'disconnected' ? (
                                                                    <DropdownMenuItem
                                                                        onClick={() =>
                                                                            handleReconnect(
                                                                                sub,
                                                                            )
                                                                        }
                                                                    >
                                                                        <Play className="mr-2 size-4 text-emerald-600" />
                                                                        Reconnect
                                                                        Service
                                                                    </DropdownMenuItem>
                                                                ) : (
                                                                    sub.status ===
                                                                        'active' && (
                                                                        <DropdownMenuItem
                                                                            onClick={() =>
                                                                                setSuspendTarget(
                                                                                    sub,
                                                                                )
                                                                            }
                                                                        >
                                                                            <Ban className="mr-2 size-4 text-amber-600" />
                                                                            Suspend
                                                                            Subscriber
                                                                        </DropdownMenuItem>
                                                                    )
                                                                )}

                                                                {sub.status !==
                                                                    'disconnected' && (
                                                                    <DropdownMenuItem
                                                                        onClick={() =>
                                                                            handleDisconnect(
                                                                                sub,
                                                                            )
                                                                        }
                                                                    >
                                                                        <PowerOff className="mr-2 size-4 text-slate-500" />
                                                                        Disconnect
                                                                        (Keep
                                                                        History)
                                                                    </DropdownMenuItem>
                                                                )}

                                                                <DropdownMenuSeparator />

                                                                <DropdownMenuItem
                                                                    onClick={() =>
                                                                        setDeleteTarget(
                                                                            sub,
                                                                        )
                                                                    }
                                                                    className="text-rose-600 focus:text-rose-600"
                                                                >
                                                                    <Trash2 className="mr-2 size-4" />
                                                                    Archive /
                                                                    Delete
                                                                </DropdownMenuItem>
                                                            </DropdownMenuContent>
                                                        </DropdownMenu>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>

                    {subscribers.last_page > 1 && (
                        <div className="flex items-center justify-between border-t px-4 py-3 text-xs text-muted-foreground">
                            <span>
                                Showing {subscribers.from ?? 0}–
                                {subscribers.to ?? 0} of {subscribers.total}{' '}
                                subscribers
                            </span>
                            <div className="flex items-center gap-2">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={subscribers.current_page <= 1}
                                    onClick={() =>
                                        router.get(
                                            subscribersIndex.url({
                                                query: {
                                                    ...filters,
                                                    page:
                                                        subscribers.current_page -
                                                        1,
                                                },
                                            }),
                                            {},
                                            { preserveScroll: true },
                                        )
                                    }
                                >
                                    Previous
                                </Button>
                                <span>
                                    Page {subscribers.current_page} of{' '}
                                    {subscribers.last_page}
                                </span>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={
                                        subscribers.current_page >=
                                        subscribers.last_page
                                    }
                                    onClick={() =>
                                        router.get(
                                            subscribersIndex.url({
                                                query: {
                                                    ...filters,
                                                    page:
                                                        subscribers.current_page +
                                                        1,
                                                },
                                            }),
                                            {},
                                            { preserveScroll: true },
                                        )
                                    }
                                >
                                    Next
                                </Button>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            <SubscriberFormSheet
                open={sheetOpen}
                onOpenChange={setSheetOpen}
                mode={sheetMode}
                subscriber={selectedSubscriber}
                routers={routers}
                plans={plans}
                config={subscriberConfig}
            />

            <MikrotikImportDialog
                open={importOpen}
                onOpenChange={setImportOpen}
                routers={routers}
                currencyCode={subscriberConfig.currency_code}
            />

            <SuspendSubscriberDialog
                subscriber={suspendTarget}
                open={suspendTarget !== null}
                onOpenChange={(open) => {
                    if (!open) {
                        setSuspendTarget(null);
                    }
                }}
                defaultMode={subscriberConfig.default_suspension_mode}
                defaultProfile={
                    suspendTarget?.router?.disconnection_profile_name ||
                    subscriberConfig.default_disconnection_profile
                }
            />

            <DeleteSubscriberDialog
                subscriber={deleteTarget}
                open={deleteTarget !== null}
                onOpenChange={(open) => {
                    if (!open) {
                        setDeleteTarget(null);
                    }
                }}
            />
        </>
    );
}

SubscribersIndexPage.layout = {
    breadcrumbs: [
        {
            title: 'Dashboard',
            href: dashboard(),
        },
        {
            title: 'Subscribers',
            href: subscribersIndex(),
        },
    ],
};
