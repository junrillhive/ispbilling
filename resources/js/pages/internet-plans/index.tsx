import { Head, Link, router } from '@inertiajs/react';
import {
    Archive,
    ArrowDownUp,
    CheckCircle2,
    DownloadCloud,
    Eye,
    EyeOff,
    Globe,
    LayoutGrid,
    List,
    MoreHorizontal,
    Pencil,
    Plus,
    RefreshCw,
    Router as RouterIcon,
    Search,
    Trash2,
    TrendingUp,
    Users,
} from 'lucide-react';
import type { FormEvent } from 'react';
import { useState } from 'react';
import Heading from '@/components/heading';
import { DeleteInternetPlanDialog } from '@/components/internet-plans/delete-internet-plan-dialog';
import { InternetPlanFormSheet } from '@/components/internet-plans/internet-plan-form-sheet';
import { MikrotikProfileImportDialog } from '@/components/internet-plans/mikrotik-profile-import-dialog';
import { SyncStatusBadge } from '@/components/subscribers/subscriber-badges';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardFooter,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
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
import {
    index as internetPlansIndex,
    sync as syncPlanRoute,
    toggleActive,
} from '@/routes/internet-plans';
import { index as subscribersIndex } from '@/routes/subscribers';
import type {
    InternetPlanCategoryOption,
    InternetPlanCategoryValue,
    InternetPlanConfig,
    InternetPlanFilters,
    InternetPlanKpis,
    InternetPlanRecord,
    PlanRouterOption,
} from '@/types/internet-plans';
import { formatCurrency } from '@/types/subscribers';

type Props = {
    plans: InternetPlanRecord[];
    kpis: InternetPlanKpis;
    categoryCounts: Record<string, number>;
    categories: InternetPlanCategoryOption[];
    filters: InternetPlanFilters;
    routers: PlanRouterOption[];
    planConfig: InternetPlanConfig;
};

const categoryBadgeStyles: Record<InternetPlanCategoryValue, string> = {
    residential:
        'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/50 dark:text-blue-300',
    business:
        'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-900/60 dark:bg-indigo-950/50 dark:text-indigo-300',
    promo: 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-300',
    complimentary:
        'border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-900/60 dark:bg-violet-950/50 dark:text-violet-300',
};

const categoryTabs = [
    { key: 'all', label: 'All Plans' },
    { key: 'residential', label: 'Residential' },
    { key: 'business', label: 'Business' },
    { key: 'promo', label: 'Promo' },
    { key: 'complimentary', label: 'Internal / Free' },
    { key: 'inactive', label: 'Inactive' },
] as const;

export default function InternetPlansIndexPage({
    plans,
    kpis,
    categoryCounts,
    categories,
    filters,
    routers,
    planConfig,
}: Props) {
    const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
    const [searchInput, setSearchInput] = useState(filters.search);
    const [sheetOpen, setSheetOpen] = useState(false);
    const [editingPlan, setEditingPlan] = useState<InternetPlanRecord | null>(
        null,
    );
    const [importOpen, setImportOpen] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<InternetPlanRecord | null>(
        null,
    );
    const [retryingId, setRetryingId] = useState<number | null>(null);

    const applyFilters = (next: Partial<InternetPlanFilters>) => {
        const merged = {
            category: next.category ?? filters.category,
            router_id: next.router_id ?? filters.router_id,
            search: next.search ?? searchInput,
        };

        const query: Record<string, string> = {};

        if (merged.category && merged.category !== 'all') {
            query.category = merged.category;
        }
        if (merged.router_id && merged.router_id !== 'all') {
            query.router_id = merged.router_id;
        }
        if (merged.search.trim() !== '') {
            query.search = merged.search.trim();
        }

        router.get(
            internetPlansIndex.url({ query }),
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

    const openCreateSheet = () => {
        setEditingPlan(null);
        setSheetOpen(true);
    };

    const openEditSheet = (plan: InternetPlanRecord) => {
        setEditingPlan(plan);
        setSheetOpen(true);
    };

    const handleRetrySync = (plan: InternetPlanRecord) => {
        setRetryingId(plan.id);
        router.post(
            syncPlanRoute.url(plan.id),
            {},
            {
                preserveScroll: true,
                onFinish: () => setRetryingId(null),
            },
        );
    };

    const handleToggleActive = (plan: InternetPlanRecord) => {
        router.post(
            toggleActive.url(plan.id),
            {},
            {
                preserveScroll: true,
            },
        );
    };

    const formatSpeedLabel = (plan: InternetPlanRecord): string => {
        if (plan.download_mbps !== null && plan.upload_mbps !== null) {
            if (plan.download_mbps === plan.upload_mbps) {
                return `${plan.download_mbps} Mbps Symmetrical`;
            }

            return `${plan.download_mbps}↓ / ${plan.upload_mbps}↑ Mbps`;
        }

        return plan.resolved_rate_limit ?? 'Unlimited / Router Default';
    };

    return (
        <>
            <Head title="Internet Plans" />

            <div className="flex h-full flex-1 flex-col gap-6 p-6">
                {/* Header */}
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <Heading
                        title="Internet Plans"
                        description="Manage residential and business PPPoE bandwidth plans, pricing, portal visibility, and two-way MikroTik /ppp/profile sync."
                    />

                    <div className="flex flex-wrap items-center gap-2">
                        {routers.length > 0 && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setImportOpen(true)}
                                className="gap-1.5"
                            >
                                <DownloadCloud className="size-4 text-blue-600" />
                                Import /ppp/profile
                            </Button>
                        )}
                        <Button
                            type="button"
                            size="sm"
                            onClick={openCreateSheet}
                            className="gap-1.5"
                        >
                            <Plus className="size-4" />
                            Create Plan
                        </Button>
                    </div>
                </div>

                {/* KPI Strip */}
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <Card className="py-4">
                        <CardContent className="flex items-center justify-between px-4 py-0">
                            <div>
                                <p className="text-xs text-muted-foreground">
                                    Active Plans
                                </p>
                                <p className="mt-1 text-2xl font-semibold tabular-nums">
                                    {kpis.active_plans}
                                </p>
                            </div>
                            <Globe className="size-5 text-cyan-500" />
                        </CardContent>
                    </Card>

                    <Card className="py-4">
                        <CardContent className="flex items-center justify-between px-4 py-0">
                            <div>
                                <p className="text-xs text-muted-foreground">
                                    Public Portal Plans
                                </p>
                                <p className="mt-1 text-2xl font-semibold text-blue-600 tabular-nums dark:text-blue-400">
                                    {kpis.public_plans}
                                </p>
                            </div>
                            <Eye className="size-5 text-blue-500" />
                        </CardContent>
                    </Card>

                    <Card className="py-4">
                        <CardContent className="flex items-center justify-between px-4 py-0">
                            <div>
                                <p className="text-xs text-muted-foreground">
                                    Assigned Subscribers
                                </p>
                                <p className="mt-1 text-2xl font-semibold tabular-nums">
                                    {kpis.assigned_subscribers}
                                </p>
                            </div>
                            <Users className="size-5 text-slate-400" />
                        </CardContent>
                    </Card>

                    <Card className="py-4">
                        <CardContent className="flex items-center justify-between px-4 py-0">
                            <div>
                                <p className="text-xs text-muted-foreground">
                                    Est. Monthly Recurring (MRR)
                                </p>
                                <p className="mt-1 text-2xl font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
                                    {formatCurrency(
                                        kpis.estimated_mrr,
                                        planConfig.currency_code,
                                    )}
                                </p>
                            </div>
                            <TrendingUp className="size-5 text-emerald-500" />
                        </CardContent>
                    </Card>
                </div>

                {/* Category Tabs + Filter Toolbar + View Switcher */}
                <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2.5">
                        <div className="flex flex-wrap gap-1.5">
                            {categoryTabs.map((tab) => {
                                const active = filters.category === tab.key;

                                return (
                                    <Button
                                        key={tab.key}
                                        type="button"
                                        size="sm"
                                        variant={active ? 'secondary' : 'ghost'}
                                        onClick={() =>
                                            applyFilters({ category: tab.key })
                                        }
                                        className={cn(
                                            'h-8 gap-2 text-xs',
                                            active &&
                                                'bg-[#edf3ff] font-medium text-[#1d63ed] hover:bg-[#e1ecff] dark:bg-blue-950/50 dark:text-blue-400',
                                        )}
                                    >
                                        <span>{tab.label}</span>
                                        <span className="rounded-full bg-black/5 px-1.5 py-0.5 text-[11px] tabular-nums dark:bg-white/10">
                                            {categoryCounts[tab.key] ?? 0}
                                        </span>
                                    </Button>
                                );
                            })}
                        </div>

                        <div className="inline-flex rounded-lg border p-0.5">
                            <Button
                                type="button"
                                size="sm"
                                variant={
                                    viewMode === 'table' ? 'secondary' : 'ghost'
                                }
                                onClick={() => setViewMode('table')}
                                className="h-7 gap-1.5 px-2.5 text-xs"
                            >
                                <List className="size-3.5" />
                                Table
                            </Button>
                            <Button
                                type="button"
                                size="sm"
                                variant={
                                    viewMode === 'cards' ? 'secondary' : 'ghost'
                                }
                                onClick={() => setViewMode('cards')}
                                className="h-7 gap-1.5 px-2.5 text-xs"
                            >
                                <LayoutGrid className="size-3.5" />
                                Cards
                            </Button>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                        <form
                            onSubmit={handleSearchSubmit}
                            className="relative min-w-[240px] flex-1"
                        >
                            <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
                            <Input
                                value={searchInput}
                                onChange={(e) => setSearchInput(e.target.value)}
                                placeholder="Search plan name, code, MikroTik profile, or rate-limit..."
                                className="h-9 pl-9"
                            />
                        </form>

                        <Select
                            value={filters.router_id}
                            onValueChange={(val) =>
                                applyFilters({ router_id: val })
                            }
                        >
                            <SelectTrigger className="h-9 w-56 text-xs">
                                <SelectValue placeholder="All Router Scopes" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">
                                    All Router Scopes
                                </SelectItem>
                                <SelectItem value="global">
                                    All Active Routers (Global)
                                </SelectItem>
                                {routers.map((r) => (
                                    <SelectItem key={r.id} value={String(r.id)}>
                                        {r.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                </div>

                {/* Empty State */}
                {plans.length === 0 ? (
                    <Card className="border-dashed py-12 text-center">
                        <CardContent className="mx-auto flex max-w-md flex-col items-center gap-2">
                            <Globe className="size-9 text-muted-foreground/50" />
                            <p className="font-medium">
                                No Internet Plans found
                            </p>
                            <p className="text-xs text-muted-foreground">
                                Create a plan to push <code>/ppp/profile</code>{' '}
                                directly to MikroTik, or import existing PPP
                                profiles from your router.
                            </p>
                            <div className="mt-2 flex gap-2">
                                {routers.length > 0 && (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => setImportOpen(true)}
                                    >
                                        Import /ppp/profile
                                    </Button>
                                )}
                                <Button
                                    type="button"
                                    size="sm"
                                    onClick={openCreateSheet}
                                >
                                    Create Plan
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                ) : viewMode === 'table' ? (
                    <div className="overflow-hidden rounded-xl border bg-card">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="border-b bg-muted/40 text-xs font-medium text-muted-foreground">
                                    <tr>
                                        <th className="px-4 py-3">
                                            Plan &amp; Category
                                        </th>
                                        <th className="px-4 py-3">
                                            MikroTik Profile &amp; Scope
                                        </th>
                                        <th className="px-4 py-3">
                                            Speed &amp; Rate-Limit
                                        </th>
                                        <th className="px-4 py-3">
                                            Monthly Rate
                                        </th>
                                        <th className="px-4 py-3">
                                            Subscribers
                                        </th>
                                        <th className="px-4 py-3">
                                            Visibility &amp; Sync
                                        </th>
                                        <th className="px-4 py-3 text-right">
                                            Actions
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {plans.map((plan) => (
                                        <tr
                                            key={plan.id}
                                            className={cn(
                                                'transition-colors hover:bg-muted/30',
                                                !plan.is_active && 'opacity-70',
                                            )}
                                        >
                                            <td className="px-4 py-3">
                                                <div className="flex flex-col gap-1">
                                                    <div className="flex items-center gap-2">
                                                        <span className="font-medium">
                                                            {plan.name}
                                                        </span>
                                                        {!plan.is_active && (
                                                            <Badge variant="secondary">
                                                                Inactive
                                                            </Badge>
                                                        )}
                                                    </div>
                                                    <div className="flex items-center gap-1.5">
                                                        <Badge
                                                            variant="outline"
                                                            className={cn(
                                                                'text-[11px]',
                                                                categoryBadgeStyles[
                                                                    plan
                                                                        .category
                                                                ],
                                                            )}
                                                        >
                                                            {
                                                                plan.category_label
                                                            }
                                                        </Badge>
                                                        {plan.code && (
                                                            <span className="font-mono text-[11px] text-muted-foreground">
                                                                {plan.code}
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </td>

                                            <td className="px-4 py-3">
                                                <div className="font-mono text-xs font-medium">
                                                    {plan.mikrotik_profile_name}
                                                </div>
                                                <div className="mt-0.5 inline-flex items-center gap-1 text-xs text-muted-foreground">
                                                    <RouterIcon className="size-3" />
                                                    {plan.router
                                                        ? plan.router.name
                                                        : 'All Active Routers (Global)'}
                                                </div>
                                            </td>

                                            <td className="px-4 py-3">
                                                <div className="flex items-center gap-1.5 text-xs font-medium">
                                                    <ArrowDownUp className="size-3.5 text-cyan-600" />
                                                    {formatSpeedLabel(plan)}
                                                </div>
                                                {plan.resolved_rate_limit && (
                                                    <span className="mt-0.5 inline-block rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                                                        {
                                                            plan.resolved_rate_limit
                                                        }
                                                    </span>
                                                )}
                                            </td>

                                            <td className="px-4 py-3">
                                                <div className="font-semibold tabular-nums">
                                                    {formatCurrency(
                                                        plan.monthly_price,
                                                        planConfig.currency_code,
                                                    )}
                                                </div>
                                                <div className="text-[11px] text-muted-foreground capitalize">
                                                    {plan.billing_cycle.replace(
                                                        '_',
                                                        '-',
                                                    )}
                                                </div>
                                            </td>

                                            <td className="px-4 py-3">
                                                <Link
                                                    href={subscribersIndex.url({
                                                        query: {
                                                            plan_id: plan.id,
                                                        },
                                                    })}
                                                    className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                                                >
                                                    <Users className="size-3.5" />
                                                    {plan.subscribers_count}{' '}
                                                    total (
                                                    {
                                                        plan.active_subscribers_count
                                                    }{' '}
                                                    active)
                                                </Link>
                                            </td>

                                            <td className="px-4 py-3">
                                                <div className="flex flex-col items-start gap-1">
                                                    {plan.is_public ? (
                                                        <span className="inline-flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400">
                                                            <Eye className="size-3.5" />
                                                            Public Portal
                                                        </span>
                                                    ) : (
                                                        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                                                            <EyeOff className="size-3.5" />
                                                            Internal / Legacy
                                                        </span>
                                                    )}
                                                    <SyncStatusBadge
                                                        syncStatus={
                                                            plan.sync_status
                                                        }
                                                        errorMessage={
                                                            plan.last_sync_error
                                                        }
                                                        onRetry={() =>
                                                            handleRetrySync(
                                                                plan,
                                                            )
                                                        }
                                                        retrying={
                                                            retryingId ===
                                                            plan.id
                                                        }
                                                    />
                                                </div>
                                            </td>

                                            <td className="px-4 py-3 text-right">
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
                                                                Plan actions
                                                            </span>
                                                        </Button>
                                                    </DropdownMenuTrigger>
                                                    <DropdownMenuContent
                                                        align="end"
                                                        className="w-48"
                                                    >
                                                        <DropdownMenuItem
                                                            onClick={() =>
                                                                openEditSheet(
                                                                    plan,
                                                                )
                                                            }
                                                        >
                                                            <Pencil className="mr-2 size-4" />
                                                            Edit Plan
                                                        </DropdownMenuItem>
                                                        <DropdownMenuItem
                                                            onClick={() =>
                                                                handleRetrySync(
                                                                    plan,
                                                                )
                                                            }
                                                        >
                                                            <RefreshCw className="mr-2 size-4" />
                                                            Sync to MikroTik
                                                        </DropdownMenuItem>
                                                        <DropdownMenuItem
                                                            onClick={() =>
                                                                handleToggleActive(
                                                                    plan,
                                                                )
                                                            }
                                                        >
                                                            {plan.is_active ? (
                                                                <>
                                                                    <Archive className="mr-2 size-4" />
                                                                    Mark
                                                                    Inactive
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <CheckCircle2 className="mr-2 size-4 text-emerald-600" />
                                                                    Activate
                                                                    Plan
                                                                </>
                                                            )}
                                                        </DropdownMenuItem>
                                                        <DropdownMenuSeparator />
                                                        <DropdownMenuItem
                                                            onClick={() =>
                                                                setDeleteTarget(
                                                                    plan,
                                                                )
                                                            }
                                                            className="text-rose-600 focus:text-rose-600"
                                                        >
                                                            <Trash2 className="mr-2 size-4" />
                                                            Delete Plan
                                                        </DropdownMenuItem>
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                ) : (
                    /* Card Grid View */
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                        {plans.map((plan) => (
                            <Card
                                key={plan.id}
                                className={cn(
                                    'flex flex-col justify-between',
                                    !plan.is_active && 'opacity-75',
                                )}
                            >
                                <CardHeader className="pb-3">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="space-y-1">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <Badge
                                                    variant="outline"
                                                    className={cn(
                                                        'text-[11px]',
                                                        categoryBadgeStyles[
                                                            plan.category
                                                        ],
                                                    )}
                                                >
                                                    {plan.category_label}
                                                </Badge>
                                                {plan.is_public ? (
                                                    <Badge
                                                        variant="secondary"
                                                        className="text-[11px]"
                                                    >
                                                        Public
                                                    </Badge>
                                                ) : (
                                                    <Badge
                                                        variant="outline"
                                                        className="text-[11px]"
                                                    >
                                                        Internal
                                                    </Badge>
                                                )}
                                                {!plan.is_active && (
                                                    <Badge variant="secondary">
                                                        Inactive
                                                    </Badge>
                                                )}
                                            </div>
                                            <CardTitle className="pt-1 text-lg">
                                                {plan.name}
                                            </CardTitle>
                                            <CardDescription className="font-mono text-xs">
                                                {plan.mikrotik_profile_name} ·{' '}
                                                {plan.router
                                                    ? plan.router.name
                                                    : 'Global (All Routers)'}
                                            </CardDescription>
                                        </div>

                                        <div className="text-right">
                                            <div className="text-xl font-bold tabular-nums">
                                                {formatCurrency(
                                                    plan.monthly_price,
                                                    planConfig.currency_code,
                                                )}
                                            </div>
                                            <div className="text-[11px] text-muted-foreground capitalize">
                                                /
                                                {plan.billing_cycle.replace(
                                                    '_',
                                                    '-',
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </CardHeader>

                                <CardContent className="space-y-3 pb-4">
                                    <div className="flex items-center justify-between rounded-lg bg-muted/50 px-3 py-2 text-xs">
                                        <span className="flex items-center gap-1.5 font-medium">
                                            <ArrowDownUp className="size-3.5 text-cyan-600" />
                                            {formatSpeedLabel(plan)}
                                        </span>
                                        {plan.resolved_rate_limit && (
                                            <code className="font-mono text-muted-foreground">
                                                {plan.resolved_rate_limit}
                                            </code>
                                        )}
                                    </div>

                                    <div className="flex items-center justify-between text-xs">
                                        <Link
                                            href={subscribersIndex.url({
                                                query: { plan_id: plan.id },
                                            })}
                                            className="inline-flex items-center gap-1 font-medium text-blue-600 hover:underline dark:text-blue-400"
                                        >
                                            <Users className="size-3.5" />
                                            {plan.subscribers_count} subscribers
                                        </Link>
                                        <SyncStatusBadge
                                            syncStatus={plan.sync_status}
                                            errorMessage={plan.last_sync_error}
                                            onRetry={() =>
                                                handleRetrySync(plan)
                                            }
                                            retrying={retryingId === plan.id}
                                        />
                                    </div>
                                </CardContent>

                                <CardFooter className="flex items-center justify-between border-t pt-3">
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => openEditSheet(plan)}
                                        className="h-8 gap-1.5 text-xs"
                                    >
                                        <Pencil className="size-3.5" />
                                        Edit
                                    </Button>

                                    <div className="flex items-center gap-1">
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            onClick={() =>
                                                handleRetrySync(plan)
                                            }
                                            className="h-8 text-xs"
                                            title="Sync to MikroTik"
                                        >
                                            <RefreshCw className="size-3.5" />
                                        </Button>
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            onClick={() =>
                                                setDeleteTarget(plan)
                                            }
                                            className="h-8 text-xs text-rose-600 hover:text-rose-700"
                                            title="Delete Plan"
                                        >
                                            <Trash2 className="size-3.5" />
                                        </Button>
                                    </div>
                                </CardFooter>
                            </Card>
                        ))}
                    </div>
                )}
            </div>

            <InternetPlanFormSheet
                open={sheetOpen}
                onOpenChange={setSheetOpen}
                plan={editingPlan}
                routers={routers}
                categories={categories}
                config={planConfig}
            />

            <MikrotikProfileImportDialog
                open={importOpen}
                onOpenChange={setImportOpen}
                routers={routers}
                categories={categories}
                currencyCode={planConfig.currency_code}
            />

            <DeleteInternetPlanDialog
                plan={deleteTarget}
                allPlans={plans}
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

InternetPlansIndexPage.layout = {
    breadcrumbs: [
        { title: 'Dashboard', href: dashboard() },
        { title: 'Internet Plans', href: internetPlansIndex() },
    ],
};
