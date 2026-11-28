import { useForm } from '@inertiajs/react';
import { Banknote, FilePlus2, Plus, Trash2 } from 'lucide-react';
import type { FormEvent } from 'react';
import { useEffect } from 'react';
import InputError from '@/components/input-error';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { store as storeManualInvoice } from '@/routes/billing';
import { store as storeInvoiceItem } from '@/routes/billing/items';
import { store as storeTransaction } from '@/routes/transactions';
import type {
    BillingSubscriberOption,
    InvoiceItemTypeOption,
    InvoiceRecord,
    InvoiceStatusValue,
    PaymentMethodOption,
} from '@/types/billing';
import { formatCurrency } from '@/types/subscribers';

export function InvoiceStatusBadge({ status }: { status: InvoiceStatusValue }) {
    const styles: Record<InvoiceStatusValue, string> = {
        paid: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300',
        unpaid: 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/50 dark:text-blue-300',
        partially_paid:
            'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-300',
        overdue:
            'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300',
        void: 'border-slate-200 bg-slate-100 text-slate-500 line-through dark:border-slate-800 dark:bg-slate-900 dark:text-slate-500',
    };

    const labels: Record<InvoiceStatusValue, string> = {
        paid: 'Paid',
        unpaid: 'Unpaid',
        partially_paid: 'Partially Paid',
        overdue: 'Overdue',
        void: 'Void',
    };

    return (
        <Badge variant="outline" className={cn('font-medium', styles[status])}>
            {labels[status]}
        </Badge>
    );
}

export function TransactionStatusBadge({
    status,
}: {
    status: 'posted' | 'voided';
}) {
    return (
        <Badge
            variant="outline"
            className={cn(
                'font-medium',
                status === 'posted'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300'
                    : 'border-slate-200 bg-slate-100 text-slate-500 line-through dark:border-slate-800 dark:bg-slate-900',
            )}
        >
            {status === 'posted' ? 'Posted' : 'Voided'}
        </Badge>
    );
}

export function RecordPaymentDialog({
    open,
    onOpenChange,
    subscribers,
    paymentMethods,
    currencyCode,
    presetSubscriberId,
    presetInvoice,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    subscribers: BillingSubscriberOption[];
    paymentMethods: PaymentMethodOption[];
    currencyCode: string;
    presetSubscriberId?: number | null;
    presetInvoice?: InvoiceRecord | null;
}) {
    const form = useForm({
        subscriber_id: '',
        invoice_id: 'auto',
        amount: '',
        payment_method: 'cash',
        reference_number: '',
        notes: '',
    });

    useEffect(() => {
        if (!open) {
            return;
        }

        form.clearErrors();

        if (presetInvoice) {
            form.setData({
                subscriber_id: String(presetInvoice.subscriber_id),
                invoice_id: String(presetInvoice.id),
                amount: String(presetInvoice.balance_due),
                payment_method: 'cash',
                reference_number: '',
                notes: '',
            });
        } else if (presetSubscriberId) {
            const matched = subscribers.find(
                (s) => s.id === presetSubscriberId,
            );
            form.setData({
                subscriber_id: String(presetSubscriberId),
                invoice_id: 'auto',
                amount:
                    matched && matched.current_balance > 0
                        ? String(matched.current_balance)
                        : '',
                payment_method: 'cash',
                reference_number: '',
                notes: '',
            });
        } else {
            form.setData({
                subscriber_id: subscribers[0] ? String(subscribers[0].id) : '',
                invoice_id: 'auto',
                amount: '',
                payment_method: 'cash',
                reference_number: '',
                notes: '',
            });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, presetInvoice?.id, presetSubscriberId]);

    const selectedSub = subscribers.find(
        (s) => String(s.id) === form.data.subscriber_id,
    );
    const enteredAmount = Number(form.data.amount) || 0;
    const referenceBalance = presetInvoice
        ? presetInvoice.balance_due
        : (selectedSub?.current_balance ?? 0);
    const excessWalletCredit = Math.max(0, enteredAmount - referenceBalance);

    const handleSubmit = (event: FormEvent) => {
        event.preventDefault();

        form.transform((data) => ({
            ...data,
            subscriber_id: Number(data.subscriber_id),
            invoice_id:
                data.invoice_id === 'auto' || data.invoice_id === ''
                    ? null
                    : Number(data.invoice_id),
            amount: Number(data.amount),
        }));

        form.post(storeTransaction.url(), {
            preserveScroll: true,
            onSuccess: () => onOpenChange(false),
        });
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Banknote className="size-5 text-emerald-600" />
                        Record Payment
                    </DialogTitle>
                    <DialogDescription>
                        {presetInvoice
                            ? `Post payment toward ${presetInvoice.invoice_number} (Balance: ${formatCurrency(presetInvoice.balance_due, currencyCode)}).`
                            : 'Post cashier or online payment. Overpayments are automatically stored as Advance Wallet Credit.'}
                    </DialogDescription>
                </DialogHeader>

                <form onSubmit={handleSubmit} className="space-y-4">
                    {!presetInvoice && (
                        <div className="grid gap-1.5">
                            <Label htmlFor="pay-subscriber">Subscriber *</Label>
                            <Select
                                value={form.data.subscriber_id}
                                onValueChange={(val) => {
                                    const sub = subscribers.find(
                                        (s) => String(s.id) === val,
                                    );
                                    form.setData((prev) => ({
                                        ...prev,
                                        subscriber_id: val,
                                        invoice_id: 'auto',
                                        amount:
                                            sub && sub.current_balance > 0
                                                ? String(sub.current_balance)
                                                : prev.amount,
                                    }));
                                }}
                            >
                                <SelectTrigger id="pay-subscriber">
                                    <SelectValue placeholder="Choose subscriber" />
                                </SelectTrigger>
                                <SelectContent>
                                    {subscribers.map((s) => (
                                        <SelectItem
                                            key={s.id}
                                            value={String(s.id)}
                                        >
                                            {s.account_number} ·{' '}
                                            {s.display_name} (Bal:{' '}
                                            {formatCurrency(
                                                s.current_balance,
                                                currencyCode,
                                            )}
                                            )
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <InputError message={form.errors.subscriber_id} />
                        </div>
                    )}

                    {!presetInvoice &&
                        selectedSub?.open_invoices &&
                        selectedSub.open_invoices.length > 0 && (
                            <div className="grid gap-1.5">
                                <Label htmlFor="pay-invoice">
                                    Apply to Statement
                                </Label>
                                <Select
                                    value={form.data.invoice_id}
                                    onValueChange={(val) => {
                                        const inv =
                                            selectedSub.open_invoices?.find(
                                                (i) => String(i.id) === val,
                                            );
                                        form.setData((prev) => ({
                                            ...prev,
                                            invoice_id: val,
                                            amount: inv
                                                ? String(inv.balance_due)
                                                : prev.amount,
                                        }));
                                    }}
                                >
                                    <SelectTrigger id="pay-invoice">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="auto">
                                            Auto-apply to Oldest Open SOA
                                        </SelectItem>
                                        {selectedSub.open_invoices.map(
                                            (inv) => (
                                                <SelectItem
                                                    key={inv.id}
                                                    value={String(inv.id)}
                                                >
                                                    {inv.invoice_number} · Due{' '}
                                                    {inv.due_date} (
                                                    {formatCurrency(
                                                        inv.balance_due,
                                                        currencyCode,
                                                    )}
                                                    )
                                                </SelectItem>
                                            ),
                                        )}
                                    </SelectContent>
                                </Select>
                            </div>
                        )}

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="grid gap-1.5">
                            <Label htmlFor="pay-amount">
                                Amount Received ({currencyCode}) *
                            </Label>
                            <Input
                                id="pay-amount"
                                type="number"
                                step="0.01"
                                min="0.01"
                                value={form.data.amount}
                                onChange={(e) =>
                                    form.setData('amount', e.target.value)
                                }
                                placeholder="1299.00"
                            />
                            <InputError message={form.errors.amount} />
                        </div>

                        <div className="grid gap-1.5">
                            <Label htmlFor="pay-method">Payment Method *</Label>
                            <Select
                                value={form.data.payment_method}
                                onValueChange={(val) =>
                                    form.setData('payment_method', val)
                                }
                            >
                                <SelectTrigger id="pay-method">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {paymentMethods.map((m) => (
                                        <SelectItem
                                            key={m.value}
                                            value={m.value}
                                        >
                                            {m.label}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <InputError message={form.errors.payment_method} />
                        </div>
                    </div>

                    {excessWalletCredit > 0.01 && (
                        <div className="rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-2 text-xs text-blue-800 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-200">
                            <strong>Advance Credit:</strong>{' '}
                            {formatCurrency(excessWalletCredit, currencyCode)}{' '}
                            will be saved to the subscriber&apos;s wallet and
                            auto-applied to their next SOA.
                        </div>
                    )}

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="grid gap-1.5">
                            <Label htmlFor="pay-ref">
                                Reference # (GCash / Bank)
                            </Label>
                            <Input
                                id="pay-ref"
                                value={form.data.reference_number}
                                onChange={(e) =>
                                    form.setData(
                                        'reference_number',
                                        e.target.value,
                                    )
                                }
                                placeholder="Optional ref number"
                            />
                        </div>
                        <div className="grid gap-1.5">
                            <Label htmlFor="pay-notes">Notes</Label>
                            <Input
                                id="pay-notes"
                                value={form.data.notes}
                                onChange={(e) =>
                                    form.setData('notes', e.target.value)
                                }
                                placeholder="Walk-in cashier payment"
                            />
                        </div>
                    </div>

                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => onOpenChange(false)}
                        >
                            Cancel
                        </Button>
                        <Button type="submit" disabled={form.processing}>
                            {form.processing
                                ? 'Posting...'
                                : 'Post Payment & Issue Receipt'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

export function CreateManualInvoiceDialog({
    open,
    onOpenChange,
    subscribers,
    itemTypes,
    currencyCode,
    presetSubscriberId,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    subscribers: BillingSubscriberOption[];
    itemTypes: InvoiceItemTypeOption[];
    currencyCode: string;
    presetSubscriberId?: number | null;
}) {
    const today = new Date().toISOString().slice(0, 10);
    const defaultDue = new Date(Date.now() + 7 * 86400000)
        .toISOString()
        .slice(0, 10);

    const form = useForm({
        subscriber_id: '',
        issue_date: today,
        due_date: defaultDue,
        notes: '',
        apply_available_credit: true,
        items: [
            {
                type: 'installation_fee',
                description: 'Fiber Installation Fee',
                quantity: '1',
                unit_price: '1500',
            },
        ],
    });

    useEffect(() => {
        if (!open) {
            return;
        }
        form.clearErrors();
        form.setData(
            'subscriber_id',
            presetSubscriberId
                ? String(presetSubscriberId)
                : subscribers[0]
                  ? String(subscribers[0].id)
                  : '',
        );
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, presetSubscriberId]);

    const addRow = () => {
        form.setData('items', [
            ...form.data.items,
            {
                type: 'other',
                description: '',
                quantity: '1',
                unit_price: '0',
            },
        ]);
    };

    const removeRow = (index: number) => {
        if (form.data.items.length <= 1) {
            return;
        }
        form.setData(
            'items',
            form.data.items.filter((_, idx) => idx !== index),
        );
    };

    const handleSubmit = (event: FormEvent) => {
        event.preventDefault();
        form.transform((data) => ({
            ...data,
            subscriber_id: Number(data.subscriber_id),
            items: data.items.map((item) => ({
                ...item,
                quantity: Number(item.quantity) || 1,
                unit_price: Number(item.unit_price) || 0,
            })),
        }));

        form.post(storeManualInvoice.url(), {
            preserveScroll: true,
            onSuccess: () => onOpenChange(false),
        });
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <FilePlus2 className="size-5 text-blue-600" />
                        Create Manual / One-Off SOA
                    </DialogTitle>
                    <DialogDescription>
                        Issue an installation fee, replacement ONU charge, or
                        custom statement of account.
                    </DialogDescription>
                </DialogHeader>

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div className="grid gap-1.5 sm:col-span-3">
                            <Label htmlFor="man-inv-sub">Subscriber *</Label>
                            <Select
                                value={form.data.subscriber_id}
                                onValueChange={(val) =>
                                    form.setData('subscriber_id', val)
                                }
                            >
                                <SelectTrigger id="man-inv-sub">
                                    <SelectValue placeholder="Choose subscriber" />
                                </SelectTrigger>
                                <SelectContent>
                                    {subscribers.map((s) => (
                                        <SelectItem
                                            key={s.id}
                                            value={String(s.id)}
                                        >
                                            {s.account_number} ·{' '}
                                            {s.display_name} ({s.pppoe_username}
                                            )
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <InputError message={form.errors.subscriber_id} />
                        </div>

                        <div className="grid gap-1.5">
                            <Label htmlFor="man-issue">Issue Date *</Label>
                            <Input
                                id="man-issue"
                                type="date"
                                value={form.data.issue_date}
                                onChange={(e) =>
                                    form.setData('issue_date', e.target.value)
                                }
                            />
                        </div>

                        <div className="grid gap-1.5">
                            <Label htmlFor="man-due">Due Date *</Label>
                            <Input
                                id="man-due"
                                type="date"
                                value={form.data.due_date}
                                onChange={(e) =>
                                    form.setData('due_date', e.target.value)
                                }
                            />
                        </div>

                        <div className="flex items-end pb-2">
                            <label
                                htmlFor="man-apply-credit"
                                className="flex cursor-pointer items-center gap-2 text-xs"
                            >
                                <Checkbox
                                    id="man-apply-credit"
                                    checked={form.data.apply_available_credit}
                                    onCheckedChange={(c) =>
                                        form.setData(
                                            'apply_available_credit',
                                            c === true,
                                        )
                                    }
                                />
                                Auto-apply wallet credit
                            </label>
                        </div>
                    </div>

                    <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                            <Label>Line Items</Label>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={addRow}
                                className="h-7 gap-1 text-xs"
                            >
                                <Plus className="size-3.5" />
                                Add Item
                            </Button>
                        </div>

                        {form.data.items.map((item, idx) => (
                            <div
                                key={idx}
                                className="grid grid-cols-12 items-end gap-2 rounded-lg border p-2.5"
                            >
                                <div className="col-span-4 grid gap-1">
                                    <Label className="text-[11px]">Type</Label>
                                    <Select
                                        value={item.type}
                                        onValueChange={(val) =>
                                            form.setData(
                                                'items',
                                                form.data.items.map((r, i) =>
                                                    i === idx
                                                        ? { ...r, type: val }
                                                        : r,
                                                ),
                                            )
                                        }
                                    >
                                        <SelectTrigger className="h-8 text-xs">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {itemTypes.map((t) => (
                                                <SelectItem
                                                    key={t.value}
                                                    value={t.value}
                                                >
                                                    {t.label}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="col-span-4 grid gap-1">
                                    <Label className="text-[11px]">
                                        Description *
                                    </Label>
                                    <Input
                                        value={item.description}
                                        onChange={(e) =>
                                            form.setData(
                                                'items',
                                                form.data.items.map((r, i) =>
                                                    i === idx
                                                        ? {
                                                              ...r,
                                                              description:
                                                                  e.target
                                                                      .value,
                                                          }
                                                        : r,
                                                ),
                                            )
                                        }
                                        placeholder="Description"
                                        className="h-8 text-xs"
                                    />
                                </div>
                                <div className="col-span-1 grid gap-1">
                                    <Label className="text-[11px]">Qty</Label>
                                    <Input
                                        type="number"
                                        min="1"
                                        step="1"
                                        value={item.quantity}
                                        onChange={(e) =>
                                            form.setData(
                                                'items',
                                                form.data.items.map((r, i) =>
                                                    i === idx
                                                        ? {
                                                              ...r,
                                                              quantity:
                                                                  e.target
                                                                      .value,
                                                          }
                                                        : r,
                                                ),
                                            )
                                        }
                                        className="h-8 px-1.5 text-xs"
                                    />
                                </div>
                                <div className="col-span-2 grid gap-1">
                                    <Label className="text-[11px]">
                                        Price ({currencyCode})
                                    </Label>
                                    <Input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        value={item.unit_price}
                                        onChange={(e) =>
                                            form.setData(
                                                'items',
                                                form.data.items.map((r, i) =>
                                                    i === idx
                                                        ? {
                                                              ...r,
                                                              unit_price:
                                                                  e.target
                                                                      .value,
                                                          }
                                                        : r,
                                                ),
                                            )
                                        }
                                        className="h-8 px-2 text-xs"
                                    />
                                </div>
                                <div className="col-span-1 flex justify-end">
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        disabled={form.data.items.length <= 1}
                                        onClick={() => removeRow(idx)}
                                        className="size-8 text-rose-600"
                                    >
                                        <Trash2 className="size-3.5" />
                                    </Button>
                                </div>
                            </div>
                        ))}
                    </div>

                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => onOpenChange(false)}
                        >
                            Cancel
                        </Button>
                        <Button type="submit" disabled={form.processing}>
                            {form.processing ? 'Creating...' : 'Create SOA'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

export function AddInvoiceItemDialog({
    invoice,
    itemTypes,
    currencyCode,
    open,
    onOpenChange,
}: {
    invoice: InvoiceRecord | null;
    itemTypes: InvoiceItemTypeOption[];
    currencyCode: string;
    open: boolean;
    onOpenChange: (open: boolean) => void;
}) {
    const form = useForm({
        type: 'rebate',
        description: 'Fiber outage rebate',
        quantity: '1',
        unit_price: '',
    });

    const handleSubmit = (event: FormEvent) => {
        event.preventDefault();

        if (!invoice) {
            return;
        }

        form.transform((data) => ({
            ...data,
            quantity: Number(data.quantity) || 1,
            unit_price: Number(data.unit_price) || 0,
        }));

        form.post(storeInvoiceItem.url(invoice.id), {
            preserveScroll: true,
            onSuccess: () => {
                form.reset('unit_price');
                onOpenChange(false);
            },
        });
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>
                        Add Rebate / Adjustment ({invoice?.invoice_number})
                    </DialogTitle>
                    <DialogDescription>
                        Rebates and Discounts automatically subtract from the
                        statement balance; other charges add to it.
                    </DialogDescription>
                </DialogHeader>

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="grid gap-1.5">
                        <Label htmlFor="adj-type">Line Item Type</Label>
                        <Select
                            value={form.data.type}
                            onValueChange={(val) => form.setData('type', val)}
                        >
                            <SelectTrigger id="adj-type">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {itemTypes.map((t) => (
                                    <SelectItem key={t.value} value={t.value}>
                                        {t.label}{' '}
                                        {t.is_deduction
                                            ? '(Deducts)'
                                            : '(Adds)'}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="grid gap-1.5">
                        <Label htmlFor="adj-desc">Description *</Label>
                        <Input
                            id="adj-desc"
                            value={form.data.description}
                            onChange={(e) =>
                                form.setData('description', e.target.value)
                            }
                            placeholder="e.g. 3-day fiber outage rebate"
                        />
                        <InputError message={form.errors.description} />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div className="grid gap-1.5">
                            <Label htmlFor="adj-qty">Quantity</Label>
                            <Input
                                id="adj-qty"
                                type="number"
                                min="0.01"
                                step="0.01"
                                value={form.data.quantity}
                                onChange={(e) =>
                                    form.setData('quantity', e.target.value)
                                }
                            />
                        </div>
                        <div className="grid gap-1.5">
                            <Label htmlFor="adj-price">
                                Amount ({currencyCode}) *
                            </Label>
                            <Input
                                id="adj-price"
                                type="number"
                                min="0.01"
                                step="0.01"
                                value={form.data.unit_price}
                                onChange={(e) =>
                                    form.setData('unit_price', e.target.value)
                                }
                                placeholder="150.00"
                            />
                            <InputError message={form.errors.unit_price} />
                        </div>
                    </div>

                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => onOpenChange(false)}
                        >
                            Cancel
                        </Button>
                        <Button type="submit" disabled={form.processing}>
                            {form.processing
                                ? 'Applying...'
                                : 'Apply Adjustment'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
