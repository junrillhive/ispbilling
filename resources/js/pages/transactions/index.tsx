import { Head, Link, router } from '@inertiajs/react';
import {
    Ban,
    Banknote,
    Building2,
    MoreHorizontal,
    Plus,
    Printer,
    Search,
    Smartphone,
    TrendingUp,
    Wallet,
} from 'lucide-react';
import type { FormEvent } from 'react';
import { useState } from 'react';
import {
    RecordPaymentDialog,
    TransactionStatusBadge,
} from '@/components/billing/billing-dialogs';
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
import { dashboard } from '@/routes';
import { show as subscriberShow } from '@/routes/subscribers';
import {
    index as transactionsIndex,
    receipt as receiptRoute,
    voidMethod as voidTransaction,
} from '@/routes/transactions';
import type {
    BillingSubscriberOption,
    CollectionKpis,
    PaymentMethodOption,
    TransactionRecord,
} from '@/types/billing';
import { formatCurrency } from '@/types/subscribers';

type PaginatedTransactions = {
    data: TransactionRecord[];
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
    from: number | null;
    to: number | null;
};

type Props = {
    transactions: PaginatedTransactions;
    kpis: CollectionKpis;
    filters: {
        status: string;
        payment_method: string;
        search: string;
        date_from: string;
        date_to: string;
    };
    paymentMethods: PaymentMethodOption[];
    subscribers: BillingSubscriberOption[];
    currencyCode: string;
};

export default function TransactionsIndexPage({
    transactions,
    kpis,
    filters,
    paymentMethods,
    subscribers,
    currencyCode,
}: Props) {
    const [searchInput, setSearchInput] = useState(filters.search);
    const [paymentOpen, setPaymentOpen] = useState(false);

    const applyFilters = (next: Partial<Props['filters']>) => {
        const merged = {
            status: next.status ?? filters.status,
            payment_method: next.payment_method ?? filters.payment_method,
            search: next.search ?? searchInput,
            date_from: next.date_from ?? filters.date_from,
            date_to: next.date_to ?? filters.date_to,
        };

        const query: Record<string, string> = {};
        if (merged.status && merged.status !== 'all') {
            query.status = merged.status;
        }
        if (merged.payment_method && merged.payment_method !== 'all') {
            query.payment_method = merged.payment_method;
        }
        if (merged.search.trim() !== '') {
            query.search = merged.search.trim();
        }
        if (merged.date_from) {
            query.date_from = merged.date_from;
        }
        if (merged.date_to) {
            query.date_to = merged.date_to;
        }

        router.get(
            transactionsIndex.url({ query }),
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

    const handleVoid = (txn: TransactionRecord) => {
        router.post(
            voidTransaction.url(txn.id),
            { void_reason: 'Voided by cashier/admin' },
            { preserveScroll: true },
        );
    };

    return (
        <>
            <Head title="Transactions" />

            <div className="flex h-full flex-1 flex-col gap-6 p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <Heading
                        title="Transactions"
                        description="Post cashier & online subscriber payments, print Official Receipts, and track daily collections."
                    />

                    <Button
                        type="button"
                        size="sm"
                        onClick={() => setPaymentOpen(true)}
                        className="gap-1.5"
                    >
                        <Plus className="size-4" />
                        Record Payment
                    </Button>
                </div>

                {/* Collection KPI Strip */}
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
                    <Card className="py-4">
                        <CardContent className="flex items-center justify-between px-4 py-0">
                            <div>
                                <p className="text-xs text-muted-foreground">
                                    Today&apos;s Collections
                                </p>
                                <p className="mt-1 text-lg font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
                                    {formatCurrency(
                                        kpis.today_total,
                                        currencyCode,
                                    )}
                                </p>
                            </div>
                            <Banknote className="size-5 text-emerald-500" />
                        </CardContent>
                    </Card>

                    <Card className="py-4">
                        <CardContent className="flex items-center justify-between px-4 py-0">
                            <div>
                                <p className="text-xs text-muted-foreground">
                                    This Month Total
                                </p>
                                <p className="mt-1 text-lg font-semibold tabular-nums">
                                    {formatCurrency(
                                        kpis.month_total,
                                        currencyCode,
                                    )}
                                </p>
                            </div>
                            <TrendingUp className="size-5 text-blue-500" />
                        </CardContent>
                    </Card>

                    <Card className="py-4">
                        <CardContent className="flex items-center justify-between px-4 py-0">
                            <div>
                                <p className="text-xs text-muted-foreground">
                                    Month Cash
                                </p>
                                <p className="mt-1 text-lg font-semibold tabular-nums">
                                    {formatCurrency(
                                        kpis.month_cash,
                                        currencyCode,
                                    )}
                                </p>
                            </div>
                            <Wallet className="size-5 text-amber-500" />
                        </CardContent>
                    </Card>

                    <Card className="py-4">
                        <CardContent className="flex items-center justify-between px-4 py-0">
                            <div>
                                <p className="text-xs text-muted-foreground">
                                    GCash / Maya
                                </p>
                                <p className="mt-1 text-lg font-semibold tabular-nums">
                                    {formatCurrency(
                                        kpis.month_ewallet,
                                        currencyCode,
                                    )}
                                </p>
                            </div>
                            <Smartphone className="size-5 text-cyan-500" />
                        </CardContent>
                    </Card>

                    <Card className="py-4">
                        <CardContent className="flex items-center justify-between px-4 py-0">
                            <div>
                                <p className="text-xs text-muted-foreground">
                                    Bank / Other
                                </p>
                                <p className="mt-1 text-lg font-semibold tabular-nums">
                                    {formatCurrency(
                                        kpis.month_bank_other,
                                        currencyCode,
                                    )}
                                </p>
                            </div>
                            <Building2 className="size-5 text-slate-400" />
                        </CardContent>
                    </Card>
                </div>

                {/* Filters */}
                <div className="flex flex-wrap items-center gap-3">
                    <form
                        onSubmit={handleSearch}
                        className="relative min-w-[220px] flex-1"
                    >
                        <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
                        <Input
                            value={searchInput}
                            onChange={(e) => setSearchInput(e.target.value)}
                            placeholder="Search OR #, reference #, account #, subscriber..."
                            className="h-9 pl-9"
                        />
                    </form>

                    <Select
                        value={filters.payment_method}
                        onValueChange={(val) =>
                            applyFilters({ payment_method: val })
                        }
                    >
                        <SelectTrigger className="h-9 w-44 text-xs">
                            <SelectValue placeholder="All Methods" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">All Methods</SelectItem>
                            {paymentMethods.map((m) => (
                                <SelectItem key={m.value} value={m.value}>
                                    {m.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>

                    <Select
                        value={filters.status}
                        onValueChange={(val) => applyFilters({ status: val })}
                    >
                        <SelectTrigger className="h-9 w-36 text-xs">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">All Status</SelectItem>
                            <SelectItem value="posted">Posted</SelectItem>
                            <SelectItem value="voided">Voided</SelectItem>
                        </SelectContent>
                    </Select>

                    <Input
                        type="date"
                        value={filters.date_from}
                        onChange={(e) =>
                            applyFilters({ date_from: e.target.value })
                        }
                        className="h-9 w-36 text-xs"
                    />
                    <Input
                        type="date"
                        value={filters.date_to}
                        onChange={(e) =>
                            applyFilters({ date_to: e.target.value })
                        }
                        className="h-9 w-36 text-xs"
                    />
                </div>

                {/* Ledger Table */}
                <div className="overflow-hidden rounded-xl border bg-card">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead className="border-b bg-muted/40 text-xs font-medium text-muted-foreground">
                                <tr>
                                    <th className="px-4 py-3">
                                        Receipt # &amp; Date
                                    </th>
                                    <th className="px-4 py-3">Subscriber</th>
                                    <th className="px-4 py-3">
                                        Method &amp; Ref
                                    </th>
                                    <th className="px-4 py-3">Applied To</th>
                                    <th className="px-4 py-3">Amount</th>
                                    <th className="px-4 py-3">
                                        Collector &amp; Status
                                    </th>
                                    <th className="px-4 py-3 text-right">
                                        Actions
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {transactions.data.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={7}
                                            className="px-6 py-12 text-center text-sm text-muted-foreground"
                                        >
                                            No payment transactions found.
                                        </td>
                                    </tr>
                                ) : (
                                    transactions.data.map((txn) => (
                                        <tr
                                            key={txn.id}
                                            className="hover:bg-muted/30"
                                        >
                                            <td className="px-4 py-3">
                                                <div className="font-mono text-xs font-semibold">
                                                    {txn.receipt_number}
                                                </div>
                                                <div className="text-[11px] text-muted-foreground">
                                                    {txn.paid_at_formatted}
                                                </div>
                                            </td>
                                            <td className="px-4 py-3">
                                                {txn.subscriber ? (
                                                    <div>
                                                        <Link
                                                            href={subscriberShow(
                                                                txn.subscriber
                                                                    .id,
                                                            )}
                                                            className="font-medium hover:text-blue-600 hover:underline"
                                                        >
                                                            {
                                                                txn.subscriber
                                                                    .display_name
                                                            }
                                                        </Link>
                                                        <div className="font-mono text-xs text-muted-foreground">
                                                            {
                                                                txn.subscriber
                                                                    .account_number
                                                            }
                                                        </div>
                                                    </div>
                                                ) : (
                                                    '—'
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-xs">
                                                <div className="font-medium">
                                                    {txn.payment_method_label}
                                                </div>
                                                {txn.reference_number && (
                                                    <div className="font-mono text-[11px] text-muted-foreground">
                                                        Ref:{' '}
                                                        {txn.reference_number}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-xs">
                                                {txn.invoice_number ? (
                                                    <span className="font-mono font-medium">
                                                        {txn.invoice_number}
                                                    </span>
                                                ) : (
                                                    <span className="text-blue-600 dark:text-blue-400">
                                                        Advance Credit
                                                    </span>
                                                )}
                                                {txn.credited_to_wallet_amount >
                                                    0 && (
                                                    <div className="text-[11px] text-blue-600 dark:text-blue-400">
                                                        +
                                                        {formatCurrency(
                                                            txn.credited_to_wallet_amount,
                                                            currencyCode,
                                                        )}{' '}
                                                        wallet credit
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 font-semibold tabular-nums">
                                                {formatCurrency(
                                                    txn.amount,
                                                    currencyCode,
                                                )}
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="flex flex-col items-start gap-1">
                                                    <TransactionStatusBadge
                                                        status={txn.status}
                                                    />
                                                    <span className="text-[11px] text-muted-foreground">
                                                        {txn.collected_by_name}
                                                    </span>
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
                                                        </Button>
                                                    </DropdownMenuTrigger>
                                                    <DropdownMenuContent
                                                        align="end"
                                                        className="w-44"
                                                    >
                                                        <DropdownMenuItem
                                                            asChild
                                                        >
                                                            <a
                                                                href={receiptRoute.url(
                                                                    txn.id,
                                                                )}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                            >
                                                                <Printer className="mr-2 size-4" />
                                                                Print Receipt
                                                            </a>
                                                        </DropdownMenuItem>
                                                        {txn.status ===
                                                            'posted' && (
                                                            <>
                                                                <DropdownMenuSeparator />
                                                                <DropdownMenuItem
                                                                    onClick={() =>
                                                                        handleVoid(
                                                                            txn,
                                                                        )
                                                                    }
                                                                    className="text-rose-600 focus:text-rose-600"
                                                                >
                                                                    <Ban className="mr-2 size-4" />
                                                                    Void Receipt
                                                                </DropdownMenuItem>
                                                            </>
                                                        )}
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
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
                open={paymentOpen}
                onOpenChange={setPaymentOpen}
                subscribers={subscribers}
                paymentMethods={paymentMethods}
                currencyCode={currencyCode}
            />
        </>
    );
}

TransactionsIndexPage.layout = {
    breadcrumbs: [
        { title: 'Dashboard', href: dashboard() },
        { title: 'Transactions', href: transactionsIndex() },
    ],
};
