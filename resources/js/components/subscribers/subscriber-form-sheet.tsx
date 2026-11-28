import { useForm } from '@inertiajs/react';
import { Gift, Plus, Router, Sparkles, UserCheck } from 'lucide-react';
import type { FormEvent } from 'react';
import { useEffect, useState } from 'react';
import InputError from '@/components/input-error';
import PasswordInput from '@/components/password-input';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetFooter,
    SheetHeader,
    SheetTitle,
} from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { store, update } from '@/routes/subscribers';
import { store as storeQuickPlan } from '@/routes/subscribers/plans';
import type {
    InternetPlanOption,
    SubscriberBillingTypeValue,
    SubscriberConfig,
    SubscriberRecord,
    SubscriberRouterOption,
    SubscriberStatusValue,
} from '@/types/subscribers';
import { formatCurrency } from '@/types/subscribers';

export type SubscriberSheetMode = 'create' | 'onboard' | 'edit';

type Props = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    mode: SubscriberSheetMode;
    subscriber: SubscriberRecord | null;
    routers: SubscriberRouterOption[];
    plans: InternetPlanOption[];
    config: SubscriberConfig;
};

function todayIsoDate(): string {
    return new Date().toISOString().slice(0, 10);
}

function dayFromIsoDate(dateValue: string): string {
    const parsed = new Date(`${dateValue}T00:00:00`);

    if (Number.isNaN(parsed.getTime())) {
        return String(new Date().getDate());
    }

    return String(parsed.getDate());
}

export function SubscriberFormSheet({
    open,
    onOpenChange,
    mode,
    subscriber,
    routers,
    plans,
    config,
}: Props) {
    const defaultRouterId =
        routers.find((r) => r.is_default)?.id ?? routers[0]?.id ?? '';

    const [showQuickPlan, setShowQuickPlan] = useState(false);

    const form = useForm({
        mikrotik_router_id: defaultRouterId ? String(defaultRouterId) : '',
        internet_plan_id: '',
        status: 'active' as SubscriberStatusValue,
        billing_type: 'paid' as SubscriberBillingTypeValue,
        pppoe_username: '',
        pppoe_password: '',
        static_remote_address: '',
        full_name: '',
        phone: '',
        email: '',
        messenger_link: '',
        street_purok: '',
        barangay: '',
        city_municipality: '',
        latitude: '',
        longitude: '',
        landmark: '',
        notes: '',
        installation_date: todayIsoDate(),
        billing_day: dayFromIsoDate(todayIsoDate()),
        custom_monthly_fee: '',
        onu_serial: '',
        mac_address: '',
        nap_box_code: '',
        nap_port: '',
    });

    const quickPlanForm = useForm({
        mikrotik_router_id: defaultRouterId ? String(defaultRouterId) : '',
        name: '',
        mikrotik_profile_name: '',
        monthly_price: '999',
        download_mbps: '50',
        upload_mbps: '50',
    });

    useEffect(() => {
        if (!open) {
            return;
        }

        form.clearErrors();

        if (subscriber && (mode === 'edit' || mode === 'onboard')) {
            const defaultInstall =
                subscriber.installation_date ?? todayIsoDate();
            const targetStatus: SubscriberStatusValue =
                mode === 'onboard' ? 'active' : subscriber.status;

            form.setData({
                mikrotik_router_id: String(subscriber.mikrotik_router_id),
                internet_plan_id: subscriber.internet_plan_id
                    ? String(subscriber.internet_plan_id)
                    : '',
                status: targetStatus,
                billing_type: subscriber.billing_type,
                pppoe_username: subscriber.pppoe_username,
                pppoe_password: '',
                static_remote_address: subscriber.static_remote_address,
                full_name: subscriber.full_name,
                phone: subscriber.phone,
                email: subscriber.email,
                messenger_link: subscriber.messenger_link,
                street_purok: subscriber.street_purok,
                barangay: subscriber.barangay,
                city_municipality: subscriber.city_municipality,
                latitude:
                    subscriber.latitude !== null
                        ? String(subscriber.latitude)
                        : '',
                longitude:
                    subscriber.longitude !== null
                        ? String(subscriber.longitude)
                        : '',
                landmark: subscriber.landmark,
                notes: subscriber.notes,
                installation_date: defaultInstall,
                billing_day:
                    subscriber.billing_day !== null
                        ? String(subscriber.billing_day)
                        : dayFromIsoDate(defaultInstall),
                custom_monthly_fee:
                    subscriber.custom_monthly_fee !== null
                        ? String(subscriber.custom_monthly_fee)
                        : '',
                onu_serial: subscriber.onu_serial,
                mac_address: subscriber.mac_address,
                nap_box_code: subscriber.nap_box_code,
                nap_port: subscriber.nap_port,
            });
        } else {
            const today = todayIsoDate();
            form.setData({
                mikrotik_router_id: defaultRouterId
                    ? String(defaultRouterId)
                    : '',
                internet_plan_id: plans[0] ? String(plans[0].id) : '',
                status: 'active',
                billing_type: 'paid',
                pppoe_username: '',
                pppoe_password: '',
                static_remote_address: '',
                full_name: '',
                phone: '',
                email: '',
                messenger_link: '',
                street_purok: '',
                barangay: '',
                city_municipality: '',
                latitude: '',
                longitude: '',
                landmark: '',
                notes: '',
                installation_date: today,
                billing_day: dayFromIsoDate(today),
                custom_monthly_fee: '',
                onu_serial: '',
                mac_address: '',
                nap_box_code: '',
                nap_port: '',
            });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, mode, subscriber?.id]);

    const availablePlans = plans.filter(
        (plan) =>
            plan.mikrotik_router_id === null ||
            String(plan.mikrotik_router_id) === form.data.mikrotik_router_id,
    );

    const isPaid = form.data.billing_type === 'paid';
    const isActivating =
        form.data.status === 'active' || form.data.status === 'suspended';

    const handleSubmit = (event: FormEvent) => {
        event.preventDefault();

        if (mode === 'create') {
            form.post(store.url(), {
                preserveScroll: true,
                onSuccess: () => onOpenChange(false),
            });

            return;
        }

        if (!subscriber) {
            return;
        }

        form.put(update.url(subscriber.id), {
            preserveScroll: true,
            onSuccess: () => onOpenChange(false),
        });
    };

    const handleQuickPlanCreate = (event: FormEvent) => {
        event.preventDefault();

        quickPlanForm.transform((data) => ({
            ...data,
            mikrotik_router_id: form.data.mikrotik_router_id || null,
        }));

        quickPlanForm.post(storeQuickPlan.url(), {
            preserveScroll: true,
            onSuccess: () => {
                setShowQuickPlan(false);
                quickPlanForm.reset('name', 'mikrotik_profile_name');
            },
        });
    };

    const title =
        mode === 'create'
            ? 'Add PPPoE Subscriber'
            : mode === 'onboard'
              ? `Onboard Waiting-List Account (${subscriber?.account_number ?? ''})`
              : `Edit Subscriber (${subscriber?.account_number ?? ''})`;

    return (
        <Sheet open={open} onOpenChange={onOpenChange}>
            <SheetContent
                side="right"
                className="flex w-full flex-col gap-0 overflow-y-auto p-0 sm:max-w-2xl"
            >
                <SheetHeader className="border-b px-6 py-4">
                    <div className="flex items-center gap-2">
                        <SheetTitle>{title}</SheetTitle>
                        {mode === 'onboard' && (
                            <Badge className="bg-amber-500 text-white">
                                Waiting List → Active
                            </Badge>
                        )}
                    </div>
                    <SheetDescription>
                        {mode === 'onboard'
                            ? 'Verify whether this imported PPPoE secret is a Regular Paid customer or a Free/Employee account, fill in customer details, and activate.'
                            : 'Changes automatically synchronize with the assigned MikroTik router PPPoE secret.'}
                    </SheetDescription>
                </SheetHeader>

                <form
                    onSubmit={handleSubmit}
                    className="flex flex-1 flex-col justify-between"
                >
                    <div className="space-y-6 px-6 py-5">
                        {/* Billing Classification Banner */}
                        <div className="space-y-2.5">
                            <Label className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                                Account Classification
                            </Label>
                            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                <button
                                    type="button"
                                    onClick={() =>
                                        form.setData('billing_type', 'paid')
                                    }
                                    className={cn(
                                        'flex items-start gap-3 rounded-lg border p-3 text-left transition-colors',
                                        isPaid
                                            ? 'border-blue-600 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/40'
                                            : 'border-border hover:bg-muted/50',
                                    )}
                                >
                                    <UserCheck className="mt-0.5 size-4 shrink-0 text-blue-600 dark:text-blue-400" />
                                    <div>
                                        <div className="text-sm font-medium">
                                            Regular Paid Subscriber
                                        </div>
                                        <div className="text-xs text-muted-foreground">
                                            Billed monthly on their individual
                                            due day.
                                        </div>
                                    </div>
                                </button>

                                <button
                                    type="button"
                                    onClick={() =>
                                        form.setData(
                                            'billing_type',
                                            'complimentary',
                                        )
                                    }
                                    className={cn(
                                        'flex items-start gap-3 rounded-lg border p-3 text-left transition-colors',
                                        !isPaid
                                            ? 'border-violet-600 bg-violet-50/70 dark:border-violet-500 dark:bg-violet-950/40'
                                            : 'border-border hover:bg-muted/50',
                                    )}
                                >
                                    <Gift className="mt-0.5 size-4 shrink-0 text-violet-600 dark:text-violet-400" />
                                    <div>
                                        <div className="text-sm font-medium">
                                            Free / Complimentary (Employee)
                                        </div>
                                        <div className="text-xs text-muted-foreground">
                                            Monitored in Subscribers; skipped
                                            during billing.
                                        </div>
                                    </div>
                                </button>
                            </div>
                        </div>

                        <Separator />

                        {/* Section 1: Router, Plan & PPPoE Credentials */}
                        <div className="space-y-4">
                            <div className="flex items-center justify-between">
                                <h3 className="flex items-center gap-2 text-sm font-semibold">
                                    <Router className="size-4 text-blue-600" />
                                    MikroTik Router &amp; PPPoE Secret
                                </h3>
                                {mode !== 'create' && (
                                    <Select
                                        value={form.data.status}
                                        onValueChange={(val) =>
                                            form.setData(
                                                'status',
                                                val as SubscriberStatusValue,
                                            )
                                        }
                                    >
                                        <SelectTrigger className="h-8 w-44 text-xs">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="active">
                                                Status: Active
                                            </SelectItem>
                                            <SelectItem value="pending_onboarding">
                                                Status: Waiting List
                                            </SelectItem>
                                            <SelectItem value="suspended">
                                                Status: Suspended
                                            </SelectItem>
                                            <SelectItem value="disconnected">
                                                Status: Disconnected
                                            </SelectItem>
                                            <SelectItem value="ignored">
                                                Status: Ignored
                                            </SelectItem>
                                        </SelectContent>
                                    </Select>
                                )}
                            </div>

                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div className="grid gap-1.5">
                                    <Label htmlFor="sub-router">
                                        MikroTik Router *
                                    </Label>
                                    <Select
                                        value={form.data.mikrotik_router_id}
                                        onValueChange={(val) =>
                                            form.setData(
                                                'mikrotik_router_id',
                                                val,
                                            )
                                        }
                                    >
                                        <SelectTrigger id="sub-router">
                                            <SelectValue placeholder="Select router" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {routers.map((r) => (
                                                <SelectItem
                                                    key={r.id}
                                                    value={String(r.id)}
                                                >
                                                    {r.name} ({r.host})
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    <InputError
                                        message={form.errors.mikrotik_router_id}
                                    />
                                </div>

                                <div className="grid gap-1.5">
                                    <div className="flex items-center justify-between">
                                        <Label htmlFor="sub-plan">
                                            Internet Plan{' '}
                                            {isActivating ? '*' : ''}
                                        </Label>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setShowQuickPlan(
                                                    (prev) => !prev,
                                                )
                                            }
                                            className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                                        >
                                            <Plus className="size-3" />
                                            Quick Add Plan
                                        </button>
                                    </div>
                                    <Select
                                        value={form.data.internet_plan_id}
                                        onValueChange={(val) =>
                                            form.setData(
                                                'internet_plan_id',
                                                val,
                                            )
                                        }
                                    >
                                        <SelectTrigger id="sub-plan">
                                            <SelectValue placeholder="Select PPPoE plan" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {availablePlans.map((plan) => (
                                                <SelectItem
                                                    key={plan.id}
                                                    value={String(plan.id)}
                                                >
                                                    {plan.name} —{' '}
                                                    {formatCurrency(
                                                        plan.monthly_price,
                                                        config.currency_code,
                                                    )}{' '}
                                                    (
                                                    {plan.mikrotik_profile_name}
                                                    )
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    <InputError
                                        message={form.errors.internet_plan_id}
                                    />
                                </div>
                            </div>

                            {showQuickPlan && (
                                <div className="space-y-3 rounded-lg border border-blue-200 bg-blue-50/50 p-3.5 dark:border-blue-900/60 dark:bg-blue-950/30">
                                    <div className="flex items-center justify-between">
                                        <span className="flex items-center gap-1.5 text-xs font-semibold text-blue-800 dark:text-blue-200">
                                            <Sparkles className="size-3.5" />
                                            Quick Create Internet Plan
                                        </span>
                                    </div>
                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                        <div className="grid gap-1">
                                            <Label className="text-xs">
                                                Plan Name *
                                            </Label>
                                            <Input
                                                value={quickPlanForm.data.name}
                                                onChange={(e) =>
                                                    quickPlanForm.setData(
                                                        'name',
                                                        e.target.value,
                                                    )
                                                }
                                                placeholder="Fiber 100 Mbps"
                                                className="h-8 text-xs"
                                            />
                                        </div>
                                        <div className="grid gap-1">
                                            <Label className="text-xs">
                                                MikroTik PPP Profile *
                                            </Label>
                                            <Input
                                                value={
                                                    quickPlanForm.data
                                                        .mikrotik_profile_name
                                                }
                                                onChange={(e) =>
                                                    quickPlanForm.setData(
                                                        'mikrotik_profile_name',
                                                        e.target.value,
                                                    )
                                                }
                                                placeholder="plan-100mbps"
                                                className="h-8 font-mono text-xs"
                                            />
                                        </div>
                                        <div className="grid gap-1">
                                            <Label className="text-xs">
                                                Monthly Price (
                                                {config.currency_code}) *
                                            </Label>
                                            <div className="flex gap-1.5">
                                                <Input
                                                    type="number"
                                                    step="0.01"
                                                    min="0"
                                                    value={
                                                        quickPlanForm.data
                                                            .monthly_price
                                                    }
                                                    onChange={(e) =>
                                                        quickPlanForm.setData(
                                                            'monthly_price',
                                                            e.target.value,
                                                        )
                                                    }
                                                    className="h-8 text-xs"
                                                />
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    className="h-8"
                                                    disabled={
                                                        quickPlanForm.processing
                                                    }
                                                    onClick={
                                                        handleQuickPlanCreate
                                                    }
                                                >
                                                    Add
                                                </Button>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}

                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                                <div className="grid gap-1.5">
                                    <Label htmlFor="pppoe-user">
                                        PPPoE Username *
                                    </Label>
                                    <Input
                                        id="pppoe-user"
                                        value={form.data.pppoe_username}
                                        onChange={(e) =>
                                            form.setData(
                                                'pppoe_username',
                                                e.target.value,
                                            )
                                        }
                                        placeholder="juan.delacruz"
                                        className="font-mono"
                                    />
                                    <InputError
                                        message={form.errors.pppoe_username}
                                    />
                                </div>

                                <div className="grid gap-1.5">
                                    <Label htmlFor="pppoe-pass">
                                        PPPoE Password{' '}
                                        {mode === 'create' ||
                                        !subscriber?.has_pppoe_password
                                            ? '*'
                                            : '(Leave blank to keep)'}
                                    </Label>
                                    <PasswordInput
                                        id="pppoe-pass"
                                        value={form.data.pppoe_password}
                                        onChange={(e) =>
                                            form.setData(
                                                'pppoe_password',
                                                e.target.value,
                                            )
                                        }
                                        placeholder={
                                            subscriber?.has_pppoe_password
                                                ? '••••••••'
                                                : 'Secret password'
                                        }
                                    />
                                    <InputError
                                        message={form.errors.pppoe_password}
                                    />
                                </div>

                                <div className="grid gap-1.5">
                                    <Label htmlFor="remote-ip">
                                        Pinned IP (Optional)
                                    </Label>
                                    <Input
                                        id="remote-ip"
                                        value={form.data.static_remote_address}
                                        onChange={(e) =>
                                            form.setData(
                                                'static_remote_address',
                                                e.target.value,
                                            )
                                        }
                                        placeholder="e.g. 10.10.10.25"
                                        className="font-mono"
                                    />
                                    <InputError
                                        message={
                                            form.errors.static_remote_address
                                        }
                                    />
                                </div>
                            </div>
                        </div>

                        <Separator />

                        {/* Section 2: Customer Identity & Contact */}
                        <div className="space-y-4">
                            <h3 className="text-sm font-semibold">
                                Customer Identity &amp; Contact
                            </h3>
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div className="grid gap-1.5">
                                    <Label htmlFor="sub-name">
                                        Full Name {isActivating ? '*' : ''}
                                    </Label>
                                    <Input
                                        id="sub-name"
                                        value={form.data.full_name}
                                        onChange={(e) =>
                                            form.setData(
                                                'full_name',
                                                e.target.value,
                                            )
                                        }
                                        placeholder="Juan Dela Cruz"
                                    />
                                    <InputError
                                        message={form.errors.full_name}
                                    />
                                </div>

                                <div className="grid gap-1.5">
                                    <Label htmlFor="sub-phone">
                                        Mobile Number{' '}
                                        {isActivating &&
                                        isPaid &&
                                        config.require_phone_number
                                            ? '*'
                                            : ''}
                                    </Label>
                                    <Input
                                        id="sub-phone"
                                        value={form.data.phone}
                                        onChange={(e) =>
                                            form.setData(
                                                'phone',
                                                e.target.value,
                                            )
                                        }
                                        placeholder="09171234567"
                                    />
                                    <InputError message={form.errors.phone} />
                                </div>

                                <div className="grid gap-1.5">
                                    <Label htmlFor="sub-email">
                                        Email Address
                                    </Label>
                                    <Input
                                        id="sub-email"
                                        type="email"
                                        value={form.data.email}
                                        onChange={(e) =>
                                            form.setData(
                                                'email',
                                                e.target.value,
                                            )
                                        }
                                        placeholder="subscriber@email.com"
                                    />
                                    <InputError message={form.errors.email} />
                                </div>

                                <div className="grid gap-1.5">
                                    <Label htmlFor="sub-messenger">
                                        Messenger / FB Link
                                    </Label>
                                    <Input
                                        id="sub-messenger"
                                        value={form.data.messenger_link}
                                        onChange={(e) =>
                                            form.setData(
                                                'messenger_link',
                                                e.target.value,
                                            )
                                        }
                                        placeholder="m.me/juandelacruz"
                                    />
                                    <InputError
                                        message={form.errors.messenger_link}
                                    />
                                </div>
                            </div>
                        </div>

                        <Separator />

                        {/* Section 3: Billing Schedule */}
                        <div className="space-y-4">
                            <h3 className="text-sm font-semibold">
                                Installation &amp; Billing Schedule
                            </h3>
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                                <div className="grid gap-1.5">
                                    <Label htmlFor="sub-install-date">
                                        Installation Date
                                    </Label>
                                    <Input
                                        id="sub-install-date"
                                        type="date"
                                        value={form.data.installation_date}
                                        onChange={(e) => {
                                            const nextDate = e.target.value;
                                            form.setData((prev) => ({
                                                ...prev,
                                                installation_date: nextDate,
                                                billing_day: nextDate
                                                    ? dayFromIsoDate(nextDate)
                                                    : prev.billing_day,
                                            }));
                                        }}
                                    />
                                    <InputError
                                        message={form.errors.installation_date}
                                    />
                                </div>

                                {isPaid && (
                                    <>
                                        <div className="grid gap-1.5">
                                            <Label htmlFor="sub-billing-day">
                                                Monthly Billing Day (1–31) *
                                            </Label>
                                            <Input
                                                id="sub-billing-day"
                                                type="number"
                                                min={1}
                                                max={31}
                                                value={form.data.billing_day}
                                                onChange={(e) =>
                                                    form.setData(
                                                        'billing_day',
                                                        e.target.value,
                                                    )
                                                }
                                            />
                                            <InputError
                                                message={
                                                    form.errors.billing_day
                                                }
                                            />
                                        </div>

                                        <div className="grid gap-1.5">
                                            <Label htmlFor="sub-custom-fee">
                                                Custom Price Override (
                                                {config.currency_code})
                                            </Label>
                                            <Input
                                                id="sub-custom-fee"
                                                type="number"
                                                step="0.01"
                                                min="0"
                                                value={
                                                    form.data.custom_monthly_fee
                                                }
                                                onChange={(e) =>
                                                    form.setData(
                                                        'custom_monthly_fee',
                                                        e.target.value,
                                                    )
                                                }
                                                placeholder="Uses plan price"
                                            />
                                            <InputError
                                                message={
                                                    form.errors
                                                        .custom_monthly_fee
                                                }
                                            />
                                        </div>
                                    </>
                                )}
                            </div>
                        </div>

                        <Separator />

                        {/* Section 4: Service Address & Coordinates */}
                        <div className="space-y-4">
                            <h3 className="text-sm font-semibold">
                                Service Address &amp; Location
                            </h3>
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                                <div className="grid gap-1.5">
                                    <Label htmlFor="sub-street">
                                        Street / Purok / Sitio
                                    </Label>
                                    <Input
                                        id="sub-street"
                                        value={form.data.street_purok}
                                        onChange={(e) =>
                                            form.setData(
                                                'street_purok',
                                                e.target.value,
                                            )
                                        }
                                        placeholder="Purok 3, Rizal St."
                                    />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label htmlFor="sub-brgy">Barangay</Label>
                                    <Input
                                        id="sub-brgy"
                                        value={form.data.barangay}
                                        onChange={(e) =>
                                            form.setData(
                                                'barangay',
                                                e.target.value,
                                            )
                                        }
                                        placeholder="Poblacion"
                                    />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label htmlFor="sub-city">
                                        City / Municipality
                                    </Label>
                                    <Input
                                        id="sub-city"
                                        value={form.data.city_municipality}
                                        onChange={(e) =>
                                            form.setData(
                                                'city_municipality',
                                                e.target.value,
                                            )
                                        }
                                        placeholder="San Carlos City"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                                <div className="grid gap-1.5">
                                    <Label htmlFor="sub-lat">
                                        Latitude{' '}
                                        {isActivating &&
                                        isPaid &&
                                        config.require_gps_coordinates
                                            ? '*'
                                            : ''}
                                    </Label>
                                    <Input
                                        id="sub-lat"
                                        value={form.data.latitude}
                                        onChange={(e) =>
                                            form.setData(
                                                'latitude',
                                                e.target.value,
                                            )
                                        }
                                        placeholder="14.5995"
                                    />
                                    <InputError
                                        message={form.errors.latitude}
                                    />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label htmlFor="sub-lng">
                                        Longitude{' '}
                                        {isActivating &&
                                        isPaid &&
                                        config.require_gps_coordinates
                                            ? '*'
                                            : ''}
                                    </Label>
                                    <Input
                                        id="sub-lng"
                                        value={form.data.longitude}
                                        onChange={(e) =>
                                            form.setData(
                                                'longitude',
                                                e.target.value,
                                            )
                                        }
                                        placeholder="120.9842"
                                    />
                                    <InputError
                                        message={form.errors.longitude}
                                    />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label htmlFor="sub-landmark">
                                        Landmark
                                    </Label>
                                    <Input
                                        id="sub-landmark"
                                        value={form.data.landmark}
                                        onChange={(e) =>
                                            form.setData(
                                                'landmark',
                                                e.target.value,
                                            )
                                        }
                                        placeholder="Near Barangay Hall"
                                    />
                                </div>
                            </div>
                        </div>

                        <Separator />

                        {/* Section 5: Optional FTTH Equipment & Notes */}
                        <div className="space-y-4">
                            <h3 className="text-sm font-semibold">
                                FTTH Equipment &amp; Notes (Optional)
                            </h3>
                            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                                <div className="grid gap-1.5">
                                    <Label htmlFor="sub-onu">ONU Serial</Label>
                                    <Input
                                        id="sub-onu"
                                        value={form.data.onu_serial}
                                        onChange={(e) =>
                                            form.setData(
                                                'onu_serial',
                                                e.target.value,
                                            )
                                        }
                                        placeholder="HWTC12345678"
                                        className="font-mono text-xs"
                                    />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label htmlFor="sub-mac">
                                        MAC / Caller-ID
                                    </Label>
                                    <Input
                                        id="sub-mac"
                                        value={form.data.mac_address}
                                        onChange={(e) =>
                                            form.setData(
                                                'mac_address',
                                                e.target.value,
                                            )
                                        }
                                        placeholder="AA:BB:CC:DD:EE:FF"
                                        className="font-mono text-xs"
                                    />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label htmlFor="sub-nap">NAP Box</Label>
                                    <Input
                                        id="sub-nap"
                                        value={form.data.nap_box_code}
                                        onChange={(e) =>
                                            form.setData(
                                                'nap_box_code',
                                                e.target.value,
                                            )
                                        }
                                        placeholder="NAP-04"
                                    />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label htmlFor="sub-port">NAP Port</Label>
                                    <Input
                                        id="sub-port"
                                        value={form.data.nap_port}
                                        onChange={(e) =>
                                            form.setData(
                                                'nap_port',
                                                e.target.value,
                                            )
                                        }
                                        placeholder="Port 3"
                                    />
                                </div>
                            </div>

                            <div className="grid gap-1.5">
                                <Label htmlFor="sub-notes">
                                    Router Comment / Internal Notes
                                </Label>
                                <Input
                                    id="sub-notes"
                                    value={form.data.notes}
                                    onChange={(e) =>
                                        form.setData('notes', e.target.value)
                                    }
                                    placeholder="Imported comment or installation notes..."
                                />
                            </div>
                        </div>
                    </div>

                    <SheetFooter className="sticky bottom-0 flex-row justify-end gap-2 border-t bg-background px-6 py-4">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => onOpenChange(false)}
                        >
                            Cancel
                        </Button>
                        <Button type="submit" disabled={form.processing}>
                            {form.processing
                                ? 'Saving & Syncing...'
                                : mode === 'onboard'
                                  ? 'Complete Onboarding & Activate'
                                  : mode === 'create'
                                    ? 'Create & Provision PPPoE'
                                    : 'Save & Sync Changes'}
                        </Button>
                    </SheetFooter>
                </form>
            </SheetContent>
        </Sheet>
    );
}
