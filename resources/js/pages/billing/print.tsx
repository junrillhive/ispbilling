import { Head } from '@inertiajs/react';
import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { InvoiceRecord } from '@/types/billing';
import { formatCurrency } from '@/types/subscribers';

type Props = {
    invoice: InvoiceRecord;
    previousBalance: number;
    company: {
        name: string;
        logoUrl: string | null;
    };
    currencyCode: string;
    footerNotes: string;
};

export default function BillingPrintPage({
    invoice,
    previousBalance,
    company,
    currencyCode,
    footerNotes,
}: Props) {
    const totalAmountDue = invoice.balance_due + previousBalance;

    return (
        <>
            <Head title={`Statement ${invoice.invoice_number}`} />

            <div className="min-h-screen bg-slate-100 p-4 sm:p-8 print:bg-white print:p-0">
                <div className="mx-auto mb-4 flex max-w-3xl items-center justify-between print:hidden">
                    <span className="text-sm font-medium text-slate-600">
                        A4 Statement of Account Preview
                    </span>
                    <Button
                        type="button"
                        onClick={() => window.print()}
                        className="gap-2"
                    >
                        <Printer className="size-4" />
                        Print / Save as PDF
                    </Button>
                </div>

                <div className="mx-auto max-w-3xl rounded-xl border bg-white p-8 text-slate-900 shadow-sm print:max-w-none print:rounded-none print:border-0 print:p-6 print:shadow-none">
                    {/* Header */}
                    <div className="flex items-start justify-between border-b border-slate-200 pb-6">
                        <div className="flex items-center gap-3">
                            {company.logoUrl && (
                                <img
                                    src={company.logoUrl}
                                    alt={company.name}
                                    className="size-12 rounded-lg object-cover"
                                />
                            )}
                            <div>
                                <h1 className="text-xl font-bold tracking-tight">
                                    {company.name}
                                </h1>
                                <p className="text-xs text-slate-500">
                                    Statement of Account
                                </p>
                            </div>
                        </div>

                        <div className="text-right">
                            <p className="font-mono text-lg font-bold text-blue-700">
                                {invoice.invoice_number}
                            </p>
                            <p className="text-xs text-slate-500">
                                Status:{' '}
                                <strong className="uppercase">
                                    {invoice.status_label}
                                </strong>
                            </p>
                        </div>
                    </div>

                    {/* Subscriber & Dates */}
                    <div className="grid grid-cols-2 gap-6 py-6 text-sm">
                        <div className="space-y-1">
                            <p className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
                                Billed To
                            </p>
                            <p className="text-base font-semibold">
                                {invoice.subscriber?.display_name ?? '—'}
                            </p>
                            <p className="font-mono text-xs text-slate-600">
                                Account: {invoice.subscriber?.account_number} ·
                                PPPoE: {invoice.subscriber?.pppoe_username}
                            </p>
                            {invoice.subscriber?.phone && (
                                <p className="text-xs text-slate-600">
                                    {invoice.subscriber.phone}
                                </p>
                            )}
                            {invoice.subscriber?.formatted_address && (
                                <p className="text-xs text-slate-600">
                                    {invoice.subscriber.formatted_address}
                                </p>
                            )}
                        </div>

                        <div className="space-y-1.5 text-right text-xs">
                            <div>
                                <span className="text-slate-500">
                                    Issue Date:{' '}
                                </span>
                                <span className="font-medium">
                                    {invoice.issue_date}
                                </span>
                            </div>
                            <div>
                                <span className="text-slate-500">
                                    Due Date:{' '}
                                </span>
                                <span className="font-semibold text-rose-700">
                                    {invoice.due_date}
                                </span>
                            </div>
                            {invoice.billing_period_start &&
                                invoice.billing_period_end && (
                                    <div>
                                        <span className="text-slate-500">
                                            Billing Period:{' '}
                                        </span>
                                        <span className="font-medium">
                                            {invoice.billing_period_start} to{' '}
                                            {invoice.billing_period_end}
                                        </span>
                                    </div>
                                )}
                        </div>
                    </div>

                    {/* Line Items */}
                    <table className="w-full border-t border-b border-slate-200 text-left text-sm">
                        <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
                            <tr>
                                <th className="px-3 py-2.5">Description</th>
                                <th className="px-3 py-2.5 text-right">Qty</th>
                                <th className="px-3 py-2.5 text-right">
                                    Unit Price
                                </th>
                                <th className="px-3 py-2.5 text-right">
                                    Amount
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {invoice.items.map((item) => (
                                <tr key={item.id}>
                                    <td className="px-3 py-2.5">
                                        <div className="font-medium">
                                            {item.description}
                                        </div>
                                        <div className="text-[11px] text-slate-500">
                                            {item.type_label}
                                        </div>
                                    </td>
                                    <td className="px-3 py-2.5 text-right tabular-nums">
                                        {item.quantity}
                                    </td>
                                    <td className="px-3 py-2.5 text-right tabular-nums">
                                        {formatCurrency(
                                            item.unit_price,
                                            currencyCode,
                                        )}
                                    </td>
                                    <td className="px-3 py-2.5 text-right font-medium tabular-nums">
                                        {formatCurrency(
                                            item.amount,
                                            currencyCode,
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>

                    {/* Totals */}
                    <div className="mt-6 flex justify-end">
                        <div className="w-full max-w-xs space-y-2 text-sm">
                            <div className="flex justify-between text-slate-600">
                                <span>Subtotal</span>
                                <span className="tabular-nums">
                                    {formatCurrency(
                                        invoice.subtotal,
                                        currencyCode,
                                    )}
                                </span>
                            </div>
                            {invoice.discount_amount > 0 && (
                                <div className="flex justify-between text-emerald-700">
                                    <span>Discounts / Rebates</span>
                                    <span className="tabular-nums">
                                        -
                                        {formatCurrency(
                                            invoice.discount_amount,
                                            currencyCode,
                                        )}
                                    </span>
                                </div>
                            )}
                            {invoice.tax_amount > 0 && (
                                <div className="flex justify-between text-slate-600">
                                    <span>Tax</span>
                                    <span className="tabular-nums">
                                        {formatCurrency(
                                            invoice.tax_amount,
                                            currencyCode,
                                        )}
                                    </span>
                                </div>
                            )}
                            {invoice.penalty_amount > 0 && (
                                <div className="flex justify-between text-rose-700">
                                    <span>Late Fee</span>
                                    <span className="tabular-nums">
                                        {formatCurrency(
                                            invoice.penalty_amount,
                                            currencyCode,
                                        )}
                                    </span>
                                </div>
                            )}
                            {invoice.credit_applied_amount > 0 && (
                                <div className="flex justify-between text-blue-700">
                                    <span>Advance Credit Applied</span>
                                    <span className="tabular-nums">
                                        -
                                        {formatCurrency(
                                            invoice.credit_applied_amount,
                                            currencyCode,
                                        )}
                                    </span>
                                </div>
                            )}
                            <div className="flex justify-between border-t pt-2 font-semibold">
                                <span>Current Charges</span>
                                <span className="tabular-nums">
                                    {formatCurrency(
                                        invoice.total_amount,
                                        currencyCode,
                                    )}
                                </span>
                            </div>
                            <div className="flex justify-between text-emerald-700">
                                <span>Amount Paid</span>
                                <span className="tabular-nums">
                                    -
                                    {formatCurrency(
                                        invoice.amount_paid,
                                        currencyCode,
                                    )}
                                </span>
                            </div>
                            {previousBalance > 0 && (
                                <div className="flex justify-between text-amber-700">
                                    <span>Previous Unpaid Balance</span>
                                    <span className="tabular-nums">
                                        {formatCurrency(
                                            previousBalance,
                                            currencyCode,
                                        )}
                                    </span>
                                </div>
                            )}
                            <div className="flex justify-between border-t-2 border-slate-900 pt-2.5 text-base font-bold">
                                <span>Total Amount Due</span>
                                <span className="tabular-nums">
                                    {formatCurrency(
                                        totalAmountDue,
                                        currencyCode,
                                    )}
                                </span>
                            </div>
                        </div>
                    </div>

                    {footerNotes && (
                        <div className="mt-8 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs whitespace-pre-line text-slate-600">
                            {footerNotes}
                        </div>
                    )}
                </div>
            </div>
        </>
    );
}
