import { Head, Link, router } from '@inertiajs/react';
import {
    AlertTriangle,
    Banknote,
    Ban,
    Calendar,
    FilePlus2,
    MoreHorizontal,
    PlusCircle,
    Printer,
    Receipt,
    RefreshCw,
    Search,
    ShieldAlert,
    TrendingUp,
} from 'lucide-react';
import type { FormEvent } from 'react';
import { useState } from 'react';
import {
    AddInvoiceItemDialog,
    CreateManualInvoiceDialog,
    InvoiceStatusBadge,
    RecordPaymentDialog,
} from '@/components/billing/billing-dialogs';
import { DisconnectionQueueDialog } from '@/components/billing/disconnection-queue-dialog';
import Heading from '@/components/heading';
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
import {
    generate,
    index as billingIndex,
    print as printInvoice,
    voidMethod as voidInvoice,
} from '@/routes/billing';
import { show as subscriberShow } from '@/routes/subscribers';
import type {
    BillingKpis,
    BillingSubscriberOption,
    InvoiceItemTypeOption,
    InvoiceRecord,
    PaymentMethodOption,
} from '@/types/billing';
import { formatCurrency } from '@/types/subscribers';

type PaginatedInvoices = {
    data: InvoiceRecord[];
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
    from: number | null;
    to: number | null;
};

type Props = {
    invoices: PaginatedInvoices;
    kpis: BillingKpis;
    statusCounts: Record<string, number>;
    filters: {
        status: string;
        search: string;
        router_id: number | null;
        month: string;
    };
    routers: { id: number; name: string }[];
    subscribers: BillingSubscriberOption[];
    paymentMethods: PaymentMethodOption[];
    itemTypes: InvoiceItemTypeOption[];
    billingConfig: {
        currency_code: string;
        invoice_prefix: string;
        grace_period_days: number;
        auto_suspend_overdue: boolean;
    };
};

const statusTabs = [
    { key: 'all', label: 'All SOAs' },
    { key: 'overdue', label: 'Overdue' },
    { key: 'unpaid', label: 'Unpaid' },
    { key: 'partially_paid', label: 'Partially Paid' },
    { key: 'paid', label: 'Paid' },
    { key: 'void', label: 'Void' },
] as const;

export default function BillingIndexPage({
    invoices,
    kpis,
    statusCounts,
    filters,
    routers,
    subscribers,
    paymentMethods,
    itemTypes,
    billingConfig,
}: Props) {
    const [searchInput, setSearchInput] = useState(filters.search);
    const [generating, setGenerating] = useState(false);
    const [queueOpen, setQueueOpen] = useState(false);
    const [manualOpen, setManualOpen] = useState(false);
    const [paymentInvoice, setPaymentInvoice] = useState<InvoiceRecord | null>(
        null,
    );
    const [adjustInvoice, setAdjustInvoice] = useState<InvoiceRecord | null>(
        null,
    );

    const applyFilters = (next: Partial<Props['filters']>) => {
        const merged = {
            status: next.status ?? filters.status,
            search: next.search ?? searchInput,
            router_id:
                next.router_id !== undefined
                    ? next.router_id
                    : filters.router_id,
            month: next.month ?? filters.month,
        };

        const query: Record<string, string | number> = {};
        if (merged.status && merged.status !== 'all') {
            query.status = merged.status;
        }
        if (merged.search.trim() !== '') {
            query.search = merged.search.trim();
        }
        if (merged.router_id) {
            query.router_id = merged.router_id;
        }
        if (merged.month) {
            query.month = merged.month;
        }

        router.get(
            billingIndex.url({ query }),
            {},
            {
                preserveState: true,
                preserveScroll: true,
                replace: true,
            },
        );
    };

    const handleSearch = (e: FormEvent) => {
        e.preventDefault();
        applyFilters({ search: searchInput });
    };

    const handleGenerate = () => {
        setGenerating(true);
        router.post(
            generate.url(),
            { router_id: filters.router_id },
            {
                preserveScroll: true,
                onFinish: () => setGenerating(false),
            },
        );
    };

    const handleVoid = (inv: InvoiceRecord) => {
        router.post(
            voidInvoice.url(inv.id),
            { void_reason: 'Voided by staff' },
            { preserveScroll: true },
        );
    };

    return (
        <>
            <Head title="Billing" />

            <div className="flex h-full flex-1 flex-col gap-6 p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <Heading
                        title="Billing (Statements of Account)"
                        description="Generate Prepaid monthly SOAs, post rebates or one-off charges, enforce overdue suspensions, and collect payments."
                    />

                    <div className="flex flex-wrap items-center gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setQueueOpen(true)}
                            className="gap-1.5"
                        >
                            <ShieldAlert className="size-4 text-rose-600" />
                            Auto-Disconnection Queue
                        </Button>

                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={handleGenerate}
                            disabled={generating}
                            className="gap-1.5"
                        >
                            <RefreshCw
                                className={cn(
                                    'size-4 text-blue-600',
                                    generating && 'animate-spin',
                                )}
                            />
                            {generating
                                ? 'Generating SOAs...'
                                : 'Generate Due SOAs'}
                        </Button>

                        <Button
                            type="button"
                            size="sm"
                            onClick={() => setManualOpen(true)}
                            className="gap-1.5"
                        >
                            <FilePlus2 className="size-4" />
                            Create Manual SOA
                        </Button>
                    </div>
                </div>

                {/* KPI Strip */}
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <Card className="py-4">
                        <CardContent className="flex items-center justify-between px-4 py-0">
                            <div>
                                <p className="text-xs text-muted-foreground">
                                    Billed This Month
                                </p>
                                <p className="mt-1 text-xl font-semibold tabular-nums">
                                    {formatCurrency(
                                        kpis.billed_this_month,
                                        billingConfig.currency_code,
                                    )}
                                </p>
                            </div>
                            <Receipt className="size-5 text-blue-500" />
                        </CardContent>
                    </Card>

                    <Card className="py-4">
                        <CardContent className="flex items-center justify-between px-4 py-0">
                            <div>
                                <p className="text-xs text-muted-foreground">
                                    Open Receivables
                                </p>
                                <p className="mt-1 text-xl font-semibold text-amber-600 tabular-nums dark:text-amber-400">
                                    {formatCurrency(
                                        kpis.open_receivables,
                                        billingConfig.currency_code,
                                    )}
                                </p>
                            </div>
                            <Calendar className="size-5 text-amber-500" />
                        </CardContent>
                    </Card>

                    <Card
                        onClick={() => applyFilters({ status: 'overdue' })}
                        className={cn(
                            'cursor-pointer py-4',
                            kpis.overdue_count > 0 &&
                                'border-rose-300 bg-rose-50/40 dark:border-rose-900/60 dark:bg-rose-950/20',
                        )}
                    >
                        <CardContent className="flex items-center justify-between px-4 py-0">
                            <div>
                                <p className="text-xs text-muted-foreground">
                                    Overdue ({kpis.overdue_count})
                                </p>
                                <p className="mt-1 text-xl font-semibold text-rose-600 tabular-nums dark:text-rose-400">
                                    {formatCurrency(
                                        kpis.overdue_amount,
                                        billingConfig.currency_code,
                                    )}
                                </p>
                            </div>
                            <AlertTriangle className="size-5 text-rose-500" />
                        </CardContent>
                    </Card>

                    <Card className="py-4">
                        <CardContent className="flex items-center justify-between px-4 py-0">
                            <div>
                                <p className="text-xs text-muted-foreground">
                                    Collected This Month
                                </p>
                                <p className="mt-1 text-xl font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
                                    {formatCurrency(
                                        kpis.collected_this_month,
                                        billingConfig.currency_code,
                                    )}
                                </p>
                            </div>
                            <TrendingUp className="size-5 text-emerald-500" />
                        </CardContent>
                    </Card>
                </div>

                {/* Tabs & Filters */}
                <div className="space-y-3">
                    <div className="flex flex-wrap gap-1.5 border-b pb-2.5">
                        {statusTabs.map((tab) => {
                            const active = filters.status === tab.key;
                            return (
                                <Button
                                    key={tab.key}
                                    type="button"
                                    size="sm"
                                    variant={active ? 'secondary' : 'ghost'}
                                    onClick={() =>
                                        applyFilters({ status: tab.key })
                                    }
                                    className={cn(
                                        'h-8 gap-2 text-xs',
                                        active &&
                                            'bg-[#edf3ff] font-medium text-[#1d63ed] hover:bg-[#e1ecff] dark:bg-blue-950/50 dark:text-blue-400',
                                    )}
                                >
                                    <span>{tab.label}</span>
                                    <span className="rounded-full bg-black/5 px-1.5 py-0.5 text-[11px] tabular-nums dark:bg-white/10">
                                        {statusCounts[tab.key] ?? 0}
                                    </span>
                                </Button>
                            );
                        })}
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                        <form
                            onSubmit={handleSearch}
                            className="relative min-w-[240px] flex-1"
                        >
                            <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
                            <Input
                                value={searchInput}
                                onChange={(e) => setSearchInput(e.target.value)}
                                placeholder="Search SOA #, account #, subscriber name, PPPoE username..."
                                className="h-9 pl-9"
                            />
                        </form>

                        <Input
                            type="month"
                            value={filters.month}
                            onChange={(e) =>
                                applyFilters({ month: e.target.value })
                            }
                            className="h-9 w-44 text-xs"
                        />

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
                    </div>
                </div>

                {/* SOA Table */}
                <div className="overflow-hidden rounded-xl border bg-card">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead className="border-b bg-muted/40 text-xs font-medium text-muted-foreground">
                                <tr>
                                    <th className="px-4 py-3">
                                        SOA # &amp; Period
                                    </th>
                                    <th className="px-4 py-3">Subscriber</th>
                                    <th className="px-4 py-3">Due Date</th>
                                    <th className="px-4 py-3">Total / Paid</th>
                                    <th className="px-4 py-3">Balance Due</th>
                                    <th className="px-4 py-3">Status</th>
                                    <th className="px-4 py-3 text-right">
                                        Actions
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {invoices.data.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={7}
                                            className="px-6 py-12 text-center text-sm text-muted-foreground"
                                        >
                                            No statements of account match your
                                            filters. Click{' '}
                                            <strong>Generate Due SOAs</strong>{' '}
                                            or{' '}
                                            <strong>Create Manual SOA</strong>.
                                        </td>
                                    </tr>
                                ) : (
                                    invoices.data.map((inv) => (
                                        <tr
                                            key={inv.id}
                                            className="hover:bg-muted/30"
                                        >
                                            <td className="px-4 py-3">
                                                <div className="font-mono text-xs font-semibold">
                                                    {inv.invoice_number}
                                                </div>
                                                <div className="text-[11px] text-muted-foreground">
                                                    {inv.billing_period_start &&
                                                    inv.billing_period_end
                                                        ? `${inv.billing_period_start} → ${inv.billing_period_end}`
                                                        : 'One-off / Manual SOA'}
                                                </div>
                                            </td>

                                            <td className="px-4 py-3">
                                                {inv.subscriber ? (
                                                    <div>
                                                        <Link
                                                            href={subscriberShow(
                                                                inv.subscriber
                                                                    .id,
                                                            )}
                                                            className="font-medium hover:text-blue-600 hover:underline"
                                                        >
                                                            {
                                                                inv.subscriber
                                                                    .display_name
                                                            }
                                                        </Link>
                                                        <div className="text-xs text-muted-foreground">
                                                            <span className="font-mono">
                                                                {
                                                                    inv
                                                                        .subscriber
                                                                        .account_number
                                                                }
                                                            </span>
                                                            {inv.subscriber
                                                                .plan_name
                                                                ? ` · ${inv.subscriber.plan_name}`
                                                                : ''}
                                                        </div>
                                                    </div>
                                                ) : (
                                                    '—'
                                                )}
                                            </td>

                                            <td className="px-4 py-3 text-xs">
                                                <div className="font-medium">
                                                    {inv.due_date}
                                                </div>
                                                <div className="text-muted-foreground">
                                                    Issued {inv.issue_date}
                                                </div>
                                            </td>

                                            <td className="px-4 py-3 text-xs tabular-nums">
                                                <div className="font-medium">
                                                    {formatCurrency(
                                                        inv.total_amount,
                                                        billingConfig.currency_code,
                                                    )}
                                                </div>
                                                <div className="text-emerald-600 dark:text-emerald-400">
                                                    Paid:{' '}
                                                    {formatCurrency(
                                                        inv.amount_paid,
                                                        billingConfig.currency_code,
                                                    )}
                                                </div>
                                            </td>

                                            <td className="px-4 py-3 font-semibold tabular-nums">
                                                {formatCurrency(
                                                    inv.balance_due,
                                                    billingConfig.currency_code,
                                                )}
                                            </td>

                                            <td className="px-4 py-3">
                                                <InvoiceStatusBadge
                                                    status={inv.status}
                                                />
                                            </td>

                                            <td className="px-4 py-3 text-right">
                                                <div className="inline-flex items-center gap-1.5">
                                                    {inv.is_open && (
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="outline"
                                                            onClick={() =>
                                                                setPaymentInvoice(
                                                                    inv,
                                                                )
                                                            }
                                                            className="h-7 gap-1 border-emerald-300 bg-emerald-50 px-2.5 text-xs text-emerald-800 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
                                                        >
                                                            <Banknote className="size-3.5" />
                                                            Pay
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
                                                            </Button>
                                                        </DropdownMenuTrigger>
                                                        <DropdownMenuContent
                                                            align="end"
                                                            className="w-48"
                                                        >
                                                            <DropdownMenuItem
                                                                asChild
                                                            >
                                                                <a
                                                                    href={printInvoice.url(
                                                                        inv.id,
                                                                    )}
                                                                    target="_blank"
                                                                    rel="noopener noreferrer"
                                                                >
                                                                    <Printer className="mr-2 size-4" />
                                                                    Print / PDF
                                                                    SOA
                                                                </a>
                                                            </DropdownMenuItem>
                                                            {inv.is_open && (
                                                                <DropdownMenuItem
                                                                    onClick={() =>
                                                                        setAdjustInvoice(
                                                                            inv,
                                                                        )
                                                                    }
                                                                >
                                                                    <PlusCircle className="mr-2 size-4" />
                                                                    Add Rebate /
                                                                    Charge
                                                                </DropdownMenuItem>
                                                            )}
                                                            {inv.is_open &&
                                                                inv.amount_paid ===
                                                                    0 && (
                                                                    <>
                                                                        <DropdownMenuSeparator />
                                                                        <DropdownMenuItem
                                                                            onClick={() =>
                                                                                handleVoid(
                                                                                    inv,
                                                                                )
                                                                            }
                                                                            className="text-rose-600 focus:text-rose-600"
                                                                        >
                                                                            <Ban className="mr-2 size-4" />
                                                                            Void
                                                                            SOA
                                                                        </DropdownMenuItem>
                                                                    </>
                                                                )}
                                                        </DropdownMenuContent>
                                                    </DropdownMenu>
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            <RecordPaymentDialog
                open={paymentInvoice !== null}
                onOpenChange={(open) => {
                    if (!open) {
                        setPaymentInvoice(null);
                    }
                }}
                subscribers={subscribers}
                paymentMethods={paymentMethods}
                currencyCode={billingConfig.currency_code}
                presetInvoice={paymentInvoice}
            />

            <CreateManualInvoiceDialog
                open={manualOpen}
                onOpenChange={setManualOpen}
                subscribers={subscribers}
                itemTypes={itemTypes}
                currencyCode={billingConfig.currency_code}
            />

            <AddInvoiceItemDialog
                invoice={adjustInvoice}
                itemTypes={itemTypes}
                currencyCode={billingConfig.currency_code}
                open={adjustInvoice !== null}
                onOpenChange={(open) => {
                    if (!open) {
                        setAdjustInvoice(null);
                    }
                }}
            />

            <DisconnectionQueueDialog
                open={queueOpen}
                onOpenChange={setQueueOpen}
                routerId={filters.router_id}
                currencyCode={billingConfig.currency_code}
            />
        </>
    );
}

BillingIndexPage.layout = {
    breadcrumbs: [
        { title: 'Dashboard', href: dashboard() },
        { title: 'Billing', href: billingIndex() },
    ],
};
