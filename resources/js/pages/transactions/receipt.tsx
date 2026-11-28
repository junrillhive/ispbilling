import { Head } from '@inertiajs/react';
import { Printer } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { TransactionRecord } from '@/types/billing';
import { formatCurrency } from '@/types/subscribers';

type Props = {
    transaction: TransactionRecord;
    subscriberBalance: {
        current_balance: number;
        credit_balance: number;
    };
    company: {
        name: string;
        logoUrl: string | null;
    };
    currencyCode: string;
    footerNotes: string;
};

export default function TransactionReceiptPage({
    transaction,
    subscriberBalance,
    company,
    currencyCode,
    footerNotes,
}: Props) {
    const [paperSize, setPaperSize] = useState<'a4' | 'pos80'>('pos80');

    return (
        <>
            <Head title={`Receipt ${transaction.receipt_number}`} />

            <div className="min-h-screen bg-slate-100 p-4 sm:p-8 print:bg-white print:p-0">
                <div className="mx-auto mb-4 flex max-w-2xl flex-wrap items-center justify-between gap-2 print:hidden">
                    <div className="inline-flex rounded-lg border bg-white p-0.5">
                        <Button
                            type="button"
                            size="sm"
                            variant={
                                paperSize === 'pos80' ? 'secondary' : 'ghost'
                            }
                            onClick={() => setPaperSize('pos80')}
                            className="h-7 text-xs"
                        >
                            80mm Thermal POS
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            variant={paperSize === 'a4' ? 'secondary' : 'ghost'}
                            onClick={() => setPaperSize('a4')}
                            className="h-7 text-xs"
                        >
                            A4 Receipt
                        </Button>
                    </div>

                    <Button
                        type="button"
                        onClick={() => window.print()}
                        className="gap-2"
                    >
                        <Printer className="size-4" />
                        Print / Save PDF
                    </Button>
                </div>

                <div
                    className={cn(
                        'mx-auto rounded-xl border bg-white text-slate-900 shadow-sm print:rounded-none print:border-0 print:shadow-none',
                        paperSize === 'pos80'
                            ? 'w-[302px] p-4 font-mono text-xs print:w-[80mm] print:p-2'
                            : 'max-w-2xl p-8 text-sm print:max-w-none print:p-6',
                    )}
                >
                    <div className="border-b border-dashed border-slate-300 pb-3 text-center">
                        {company.logoUrl && (
                            <img
                                src={company.logoUrl}
                                alt={company.name}
                                className="mx-auto mb-2 size-10 rounded object-cover"
                            />
                        )}
                        <h1 className="text-base font-bold">{company.name}</h1>
                        <p className="text-[11px] tracking-wider text-slate-500 uppercase">
                            Official Payment Receipt
                        </p>
                        {transaction.status === 'voided' && (
                            <p className="mt-1 font-bold text-rose-600 uppercase">
                                *** VOIDED ***
                            </p>
                        )}
                    </div>

                    <div className="space-y-1.5 border-b border-dashed border-slate-300 py-3">
                        <div className="flex justify-between">
                            <span className="text-slate-500">Receipt #:</span>
                            <span className="font-bold">
                                {transaction.receipt_number}
                            </span>
                        </div>
                        <div className="flex justify-between">
                            <span className="text-slate-500">Date:</span>
                            <span>{transaction.paid_at_formatted}</span>
                        </div>
                        <div className="flex justify-between">
                            <span className="text-slate-500">Subscriber:</span>
                            <span className="font-semibold">
                                {transaction.subscriber?.display_name ?? '—'}
                            </span>
                        </div>
                        <div className="flex justify-between">
                            <span className="text-slate-500">Account #:</span>
                            <span>
                                {transaction.subscriber?.account_number}
                            </span>
                        </div>
                        <div className="flex justify-between">
                            <span className="text-slate-500">Method:</span>
                            <span>{transaction.payment_method_label}</span>
                        </div>
                        {transaction.reference_number && (
                            <div className="flex justify-between">
                                <span className="text-slate-500">Ref #:</span>
                                <span>{transaction.reference_number}</span>
                            </div>
                        )}
                        {transaction.invoice_number && (
                            <div className="flex justify-between">
                                <span className="text-slate-500">SOA #:</span>
                                <span>{transaction.invoice_number}</span>
                            </div>
                        )}
                    </div>

                    <div className="space-y-1.5 border-b border-dashed border-slate-300 py-3">
                        <div className="flex justify-between text-base font-bold">
                            <span>Amount Paid</span>
                            <span>
                                {formatCurrency(
                                    transaction.amount,
                                    currencyCode,
                                )}
                            </span>
                        </div>
                        {transaction.applied_to_invoice_amount > 0 && (
                            <div className="flex justify-between text-slate-600">
                                <span>Applied to SOA</span>
                                <span>
                                    {formatCurrency(
                                        transaction.applied_to_invoice_amount,
                                        currencyCode,
                                    )}
                                </span>
                            </div>
                        )}
                        {transaction.credited_to_wallet_amount > 0 && (
                            <div className="flex justify-between text-blue-700">
                                <span>Advance Credit</span>
                                <span>
                                    {formatCurrency(
                                        transaction.credited_to_wallet_amount,
                                        currencyCode,
                                    )}
                                </span>
                            </div>
                        )}
                    </div>

                    <div className="space-y-1 py-3 text-[11px] text-slate-600">
                        <div className="flex justify-between">
                            <span>Remaining Balance:</span>
                            <span className="font-semibold">
                                {formatCurrency(
                                    subscriberBalance.current_balance,
                                    currencyCode,
                                )}
                            </span>
                        </div>
                        {subscriberBalance.credit_balance > 0 && (
                            <div className="flex justify-between text-blue-700">
                                <span>Wallet Credit Balance:</span>
                                <span className="font-semibold">
                                    {formatCurrency(
                                        subscriberBalance.credit_balance,
                                        currencyCode,
                                    )}
                                </span>
                            </div>
                        )}
                        <div className="flex justify-between">
                            <span>Cashier:</span>
                            <span>{transaction.collected_by_name}</span>
                        </div>
                    </div>

                    {footerNotes && (
                        <div className="border-t border-dashed border-slate-300 pt-3 text-center text-[11px] whitespace-pre-line text-slate-500">
                            {footerNotes}
                        </div>
                    )}
                </div>
            </div>
        </>
    );
}
