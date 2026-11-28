import { useForm } from '@inertiajs/react';
import { RefreshCw } from 'lucide-react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { profiles as fetchRouterProfiles } from '@/actions/App/Http/Controllers/Settings/MikrotikRouterController';
import PasswordInput from '@/components/password-input';
import {
    SettingsCard,
    SettingsField,
    SettingsSaveBar,
    SettingsToggleRow,
} from '@/components/settings/settings-primitives';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { update as updateSettings } from '@/routes/settings';
import type {
    BillingSettings,
    EmailSettings,
    MikrotikRouterItem,
    NavigationSettings,
} from '@/types/settings';

export function NavigationTabForm({
    initialValues,
}: {
    initialValues: NavigationSettings;
}) {
    const { data, setData, post, processing, errors } =
        useForm<NavigationSettings>(initialValues);

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        post(updateSettings.url('navigation'), { preserveScroll: true });
    };

    const visibilityItems: Array<{
        key: keyof Pick<
            NavigationSettings,
            | 'show_subscribers'
            | 'show_billing'
            | 'show_internet_plans'
            | 'show_geo_mapping'
            | 'show_installation_tracker'
            | 'show_requests'
            | 'show_reports'
        >;
        label: string;
        description: string;
    }> = [
        {
            key: 'show_subscribers',
            label: 'Subscribers',
            description:
                'Customer accounts, PPPoE/Hotspot sessions, and connection status.',
        },
        {
            key: 'show_billing',
            label: 'Billing & Statements',
            description:
                'Invoices, Statements of Account (SOA), payments, and collections.',
        },
        {
            key: 'show_internet_plans',
            label: 'Internet Plans',
            description:
                'Bandwidth packages, pricing tiers, and speed profiles.',
        },
        {
            key: 'show_geo_mapping',
            label: 'Geo Mapping',
            description:
                'NAP boxes, fiber routes, and subscriber pin locations on the map.',
        },
        {
            key: 'show_installation_tracker',
            label: 'Installation Tracker',
            description:
                'Field technician dispatch, job orders, and activation checklists.',
        },
        {
            key: 'show_requests',
            label: 'Requests & Tickets',
            description:
                'Subscriber support tickets, plan upgrades, and relocation requests.',
        },
        {
            key: 'show_reports',
            label: 'Reports & Analytics',
            description:
                'Revenue summaries, collection efficiency, and churn metrics.',
        },
    ];

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            <SettingsCard
                title="Navigation Preferences"
                description="Configure default workspace landing behavior and sidebar layout for your staff."
            >
                <div className="grid gap-5 sm:grid-cols-2">
                    <SettingsField
                        label="Default Landing Page"
                        htmlFor="default_landing_page"
                        description="First screen shown after staff sign in."
                        error={errors.default_landing_page}
                    >
                        <Select
                            value={data.default_landing_page}
                            onValueChange={(
                                value: NavigationSettings['default_landing_page'],
                            ) => setData('default_landing_page', value)}
                        >
                            <SelectTrigger
                                id="default_landing_page"
                                className="h-10 w-full rounded-lg"
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="dashboard">
                                    Dashboard Overview
                                </SelectItem>
                                <SelectItem value="subscribers">
                                    Subscribers Directory
                                </SelectItem>
                                <SelectItem value="billing">
                                    Billing & Invoices
                                </SelectItem>
                                <SelectItem value="installation_tracker">
                                    Installation Tracker
                                </SelectItem>
                                <SelectItem value="requests">
                                    Support Requests
                                </SelectItem>
                            </SelectContent>
                        </Select>
                    </SettingsField>

                    <SettingsField
                        label="Default Sidebar State"
                        htmlFor="sidebar_default_state"
                        description="Initial sidebar state for new browser sessions."
                        error={errors.sidebar_default_state}
                    >
                        <Select
                            value={data.sidebar_default_state}
                            onValueChange={(
                                value: NavigationSettings['sidebar_default_state'],
                            ) => setData('sidebar_default_state', value)}
                        >
                            <SelectTrigger
                                id="sidebar_default_state"
                                className="h-10 w-full rounded-lg"
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="expanded">
                                    Expanded (icons and labels)
                                </SelectItem>
                                <SelectItem value="collapsed">
                                    Collapsed (compact icons only)
                                </SelectItem>
                            </SelectContent>
                        </Select>
                    </SettingsField>
                </div>

                <SettingsToggleRow
                    id="enable_quick_search"
                    label="Enable global quick search bar"
                    description="Allow staff to jump between subscribers, account numbers, and invoices using keyboard shortcuts."
                    checked={data.enable_quick_search}
                    onCheckedChange={(checked) =>
                        setData('enable_quick_search', checked)
                    }
                />
            </SettingsCard>

            <SettingsCard
                title="Visible Sidebar Modules"
                description="Choose which operational modules appear in the main navigation menu."
            >
                <div className="grid gap-3 sm:grid-cols-2">
                    {visibilityItems.map((item) => (
                        <SettingsToggleRow
                            key={item.key}
                            id={item.key}
                            label={item.label}
                            description={item.description}
                            checked={data[item.key]}
                            onCheckedChange={(checked) =>
                                setData(item.key, checked)
                            }
                        />
                    ))}
                </div>
            </SettingsCard>

            <SettingsSaveBar processing={processing} />
        </form>
    );
}

type EmailFormValues = Omit<EmailSettings, 'has_smtp_password'> & {
    clear_smtp_password: boolean;
};

export function EmailTabForm({
    initialValues,
}: {
    initialValues: EmailSettings;
}) {
    const { data, setData, post, processing, errors } =
        useForm<EmailFormValues>({
            mail_driver: initialValues.mail_driver,
            mail_from_name: initialValues.mail_from_name,
            mail_from_address: initialValues.mail_from_address,
            mail_reply_to_address: initialValues.mail_reply_to_address,
            smtp_host: initialValues.smtp_host,
            smtp_port: initialValues.smtp_port,
            smtp_encryption: initialValues.smtp_encryption,
            smtp_username: initialValues.smtp_username,
            smtp_password: '',
            clear_smtp_password: false,
            send_statement_email: initialValues.send_statement_email,
            send_payment_receipt_email:
                initialValues.send_payment_receipt_email,
            send_overdue_reminder_email:
                initialValues.send_overdue_reminder_email,
        });

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        post(updateSettings.url('email'), { preserveScroll: true });
    };

    const hasSavedPassword =
        initialValues.has_smtp_password && !data.clear_smtp_password;

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            <SettingsCard
                title="Sender Identity & Mail Delivery"
                description="Configure how billing statements, receipts, and subscriber alerts are sent."
            >
                <SettingsField
                    label="Delivery Transport"
                    htmlFor="mail_driver"
                    description="Use the built-in system mailer or connect your own custom SMTP relay."
                    error={errors.mail_driver}
                >
                    <Select
                        value={data.mail_driver}
                        onValueChange={(value: 'system' | 'smtp') =>
                            setData('mail_driver', value)
                        }
                    >
                        <SelectTrigger
                            id="mail_driver"
                            className="h-10 w-full rounded-lg"
                        >
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="system">
                                Default System Mailer
                            </SelectItem>
                            <SelectItem value="smtp">
                                Custom SMTP Server
                            </SelectItem>
                        </SelectContent>
                    </Select>
                </SettingsField>

                <div className="grid gap-5 sm:grid-cols-3">
                    <SettingsField
                        label="Sender Name"
                        htmlFor="mail_from_name"
                        error={errors.mail_from_name}
                    >
                        <Input
                            id="mail_from_name"
                            value={data.mail_from_name}
                            onChange={(event) =>
                                setData('mail_from_name', event.target.value)
                            }
                            placeholder="Acme Fiber Billing"
                            className="h-10 rounded-lg"
                        />
                    </SettingsField>

                    <SettingsField
                        label="From Email Address"
                        htmlFor="mail_from_address"
                        error={errors.mail_from_address}
                    >
                        <Input
                            id="mail_from_address"
                            type="email"
                            value={data.mail_from_address}
                            onChange={(event) =>
                                setData('mail_from_address', event.target.value)
                            }
                            placeholder="billing@example.com"
                            className="h-10 rounded-lg"
                        />
                    </SettingsField>

                    <SettingsField
                        label="Reply-To Address"
                        htmlFor="mail_reply_to_address"
                        error={errors.mail_reply_to_address}
                    >
                        <Input
                            id="mail_reply_to_address"
                            type="email"
                            value={data.mail_reply_to_address}
                            onChange={(event) =>
                                setData(
                                    'mail_reply_to_address',
                                    event.target.value,
                                )
                            }
                            placeholder="support@example.com"
                            className="h-10 rounded-lg"
                        />
                    </SettingsField>
                </div>

                {data.mail_driver === 'smtp' && (
                    <div className="space-y-5 rounded-lg border border-border bg-muted/20 p-4">
                        <div className="grid gap-5 sm:grid-cols-3">
                            <SettingsField
                                label="SMTP Host"
                                htmlFor="smtp_host"
                                error={errors.smtp_host}
                            >
                                <Input
                                    id="smtp_host"
                                    value={data.smtp_host}
                                    onChange={(event) =>
                                        setData('smtp_host', event.target.value)
                                    }
                                    placeholder="smtp.mailgun.org"
                                    className="h-10 rounded-lg"
                                />
                            </SettingsField>

                            <SettingsField
                                label="SMTP Port"
                                htmlFor="smtp_port"
                                error={errors.smtp_port}
                            >
                                <Input
                                    id="smtp_port"
                                    type="number"
                                    min={1}
                                    max={65535}
                                    value={data.smtp_port}
                                    onChange={(event) =>
                                        setData(
                                            'smtp_port',
                                            Number(event.target.value),
                                        )
                                    }
                                    className="h-10 rounded-lg"
                                />
                            </SettingsField>

                            <SettingsField
                                label="Encryption"
                                htmlFor="smtp_encryption"
                                error={errors.smtp_encryption}
                            >
                                <Select
                                    value={data.smtp_encryption}
                                    onValueChange={(
                                        value: 'tls' | 'ssl' | 'none',
                                    ) => setData('smtp_encryption', value)}
                                >
                                    <SelectTrigger
                                        id="smtp_encryption"
                                        className="h-10 w-full rounded-lg"
                                    >
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="tls">TLS</SelectItem>
                                        <SelectItem value="ssl">SSL</SelectItem>
                                        <SelectItem value="none">
                                            None
                                        </SelectItem>
                                    </SelectContent>
                                </Select>
                            </SettingsField>
                        </div>

                        <div className="grid gap-5 sm:grid-cols-2">
                            <SettingsField
                                label="SMTP Username"
                                htmlFor="smtp_username"
                                error={errors.smtp_username}
                            >
                                <Input
                                    id="smtp_username"
                                    value={data.smtp_username}
                                    onChange={(event) =>
                                        setData(
                                            'smtp_username',
                                            event.target.value,
                                        )
                                    }
                                    placeholder="postmaster@example.com"
                                    className="h-10 rounded-lg"
                                />
                            </SettingsField>

                            <SettingsField
                                label="SMTP Password"
                                htmlFor="smtp_password"
                                description={
                                    hasSavedPassword
                                        ? 'Encrypted password stored. Leave blank to keep existing password.'
                                        : 'Stored encrypted at rest.'
                                }
                                error={errors.smtp_password}
                            >
                                <div className="flex items-center gap-2">
                                    <PasswordInput
                                        id="smtp_password"
                                        value={data.smtp_password}
                                        onChange={(event) =>
                                            setData((previous) => ({
                                                ...previous,
                                                smtp_password:
                                                    event.target.value,
                                                clear_smtp_password: false,
                                            }))
                                        }
                                        placeholder={
                                            hasSavedPassword
                                                ? '••••••••••••'
                                                : 'Enter SMTP password'
                                        }
                                        className="h-10 rounded-lg"
                                    />
                                    {hasSavedPassword && (
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() =>
                                                setData(
                                                    'clear_smtp_password',
                                                    true,
                                                )
                                            }
                                        >
                                            Clear
                                        </Button>
                                    )}
                                </div>
                                {hasSavedPassword && (
                                    <Badge
                                        variant="secondary"
                                        className="mt-1 text-[11px]"
                                    >
                                        Saved & encrypted
                                    </Badge>
                                )}
                            </SettingsField>
                        </div>
                    </div>
                )}
            </SettingsCard>

            <SettingsCard
                title="Automated Subscriber Emails"
                description="Choose which billing events automatically send email notifications to subscribers."
            >
                <div className="space-y-3">
                    <SettingsToggleRow
                        id="send_statement_email"
                        label="Send Statement of Account (SOA) automatically"
                        description="Email the PDF statement to subscribers as soon as their monthly bill is generated."
                        checked={data.send_statement_email}
                        onCheckedChange={(checked) =>
                            setData('send_statement_email', checked)
                        }
                    />
                    <SettingsToggleRow
                        id="send_payment_receipt_email"
                        label="Send official payment confirmation"
                        description="Email an itemized receipt immediately when a subscriber payment is posted."
                        checked={data.send_payment_receipt_email}
                        onCheckedChange={(checked) =>
                            setData('send_payment_receipt_email', checked)
                        }
                    />
                    <SettingsToggleRow
                        id="send_overdue_reminder_email"
                        label="Send overdue & disconnection reminders"
                        description="Warn subscribers before automatic suspension when an invoice passes its due date."
                        checked={data.send_overdue_reminder_email}
                        onCheckedChange={(checked) =>
                            setData('send_overdue_reminder_email', checked)
                        }
                    />
                </div>
            </SettingsCard>

            <SettingsSaveBar processing={processing} />
        </form>
    );
}

export function BillingTabForm({
    initialValues,
    routers = [],
}: {
    initialValues: BillingSettings;
    routers?: MikrotikRouterItem[];
}) {
    const { data, setData, post, processing, errors } =
        useForm<BillingSettings>(initialValues);
    const [selectedProfileRouterId, setSelectedProfileRouterId] = useState(
        routers[0] ? String(routers[0].id) : '',
    );
    const [loadingProfiles, setLoadingProfiles] = useState(false);
    const [discoveredProfiles, setDiscoveredProfiles] = useState<
        { name: string; rate_limit: string; remote_address: string }[]
    >([]);
    const [profileFetchError, setProfileFetchError] = useState<string | null>(
        null,
    );

    const handleFetchProfiles = async () => {
        if (!selectedProfileRouterId) {
            return;
        }

        setLoadingProfiles(true);
        setProfileFetchError(null);

        try {
            const response = await fetch(
                fetchRouterProfiles.url(Number(selectedProfileRouterId)),
                { headers: { Accept: 'application/json' } },
            );
            const result = (await response.json()) as {
                ok: boolean;
                message?: string;
                profiles?: {
                    name: string;
                    rate_limit: string;
                    remote_address: string;
                }[];
            };

            if (!result.ok) {
                setProfileFetchError(
                    result.message ?? 'Could not fetch profiles from MikroTik.',
                );
                setDiscoveredProfiles([]);
            } else {
                setDiscoveredProfiles(result.profiles ?? []);
            }
        } catch {
            setProfileFetchError('Unable to reach MikroTik profile endpoint.');
        } finally {
            setLoadingProfiles(false);
        }
    };

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        post(updateSettings.url('billing'), { preserveScroll: true });
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            <SettingsCard
                title="Currency, Tax & Invoicing"
                description="Configure statement numbering, currency formatting, and tax calculation rules."
            >
                <div className="grid gap-5 sm:grid-cols-3">
                    <SettingsField
                        label="Billing Currency"
                        htmlFor="currency_code"
                        error={errors.currency_code}
                    >
                        <Select
                            value={data.currency_code}
                            onValueChange={(
                                value: BillingSettings['currency_code'],
                            ) => setData('currency_code', value)}
                        >
                            <SelectTrigger
                                id="currency_code"
                                className="h-10 w-full rounded-lg"
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="PHP">
                                    PHP — Philippine Peso (₱)
                                </SelectItem>
                                <SelectItem value="USD">
                                    USD — US Dollar ($)
                                </SelectItem>
                                <SelectItem value="EUR">
                                    EUR — Euro (€)
                                </SelectItem>
                                <SelectItem value="GBP">
                                    GBP — British Pound (£)
                                </SelectItem>
                                <SelectItem value="IDR">
                                    IDR — Indonesian Rupiah (Rp)
                                </SelectItem>
                                <SelectItem value="MYR">
                                    MYR — Malaysian Ringgit (RM)
                                </SelectItem>
                            </SelectContent>
                        </Select>
                    </SettingsField>

                    <SettingsField
                        label="Statement / Invoice Prefix"
                        htmlFor="invoice_prefix"
                        error={errors.invoice_prefix}
                    >
                        <Input
                            id="invoice_prefix"
                            value={data.invoice_prefix}
                            onChange={(event) =>
                                setData('invoice_prefix', event.target.value)
                            }
                            placeholder="SOA-"
                            className="h-10 rounded-lg"
                        />
                    </SettingsField>

                    <SettingsField
                        label="Tax / VAT Rate (%)"
                        htmlFor="tax_rate_percent"
                        error={errors.tax_rate_percent}
                    >
                        <Input
                            id="tax_rate_percent"
                            type="number"
                            step="0.01"
                            min={0}
                            max={100}
                            value={data.tax_rate_percent}
                            onChange={(event) =>
                                setData(
                                    'tax_rate_percent',
                                    Number(event.target.value),
                                )
                            }
                            className="h-10 rounded-lg"
                        />
                    </SettingsField>
                </div>

                <SettingsToggleRow
                    id="tax_inclusive"
                    label="Plan prices already include tax (tax-inclusive)"
                    description="When enabled, VAT/tax is broken down from the plan price instead of added on top."
                    checked={data.tax_inclusive}
                    onCheckedChange={(checked) =>
                        setData('tax_inclusive', checked)
                    }
                />
            </SettingsCard>

            <SettingsCard
                title="Billing Cycle, Disconnection & Late Fees"
                description="Automate statement generation lead times, grace periods, and overdue suspension."
            >
                <div className="grid gap-5 sm:grid-cols-3">
                    <SettingsField
                        label="Generate Bill Before Due (Days)"
                        htmlFor="billing_generation_days_before_due"
                        error={errors.billing_generation_days_before_due}
                    >
                        <Input
                            id="billing_generation_days_before_due"
                            type="number"
                            min={0}
                            max={30}
                            value={data.billing_generation_days_before_due}
                            onChange={(event) =>
                                setData(
                                    'billing_generation_days_before_due',
                                    Number(event.target.value),
                                )
                            }
                            className="h-10 rounded-lg"
                        />
                    </SettingsField>

                    <SettingsField
                        label="Payment Terms (Days)"
                        htmlFor="payment_due_days"
                        error={errors.payment_due_days}
                    >
                        <Input
                            id="payment_due_days"
                            type="number"
                            min={1}
                            max={60}
                            value={data.payment_due_days}
                            onChange={(event) =>
                                setData(
                                    'payment_due_days',
                                    Number(event.target.value),
                                )
                            }
                            className="h-10 rounded-lg"
                        />
                    </SettingsField>

                    <SettingsField
                        label="Overdue Grace Period (Days)"
                        htmlFor="grace_period_days"
                        error={errors.grace_period_days}
                    >
                        <Input
                            id="grace_period_days"
                            type="number"
                            min={0}
                            max={30}
                            value={data.grace_period_days}
                            onChange={(event) =>
                                setData(
                                    'grace_period_days',
                                    Number(event.target.value),
                                )
                            }
                            className="h-10 rounded-lg"
                        />
                    </SettingsField>
                </div>

                <div className="grid gap-5 sm:grid-cols-2">
                    <SettingsField
                        label="Late Payment Penalty"
                        htmlFor="late_fee_type"
                        error={errors.late_fee_type}
                    >
                        <Select
                            value={data.late_fee_type}
                            onValueChange={(
                                value: BillingSettings['late_fee_type'],
                            ) => setData('late_fee_type', value)}
                        >
                            <SelectTrigger
                                id="late_fee_type"
                                className="h-10 w-full rounded-lg"
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="none">
                                    No late fee
                                </SelectItem>
                                <SelectItem value="fixed">
                                    Fixed amount
                                </SelectItem>
                                <SelectItem value="percentage">
                                    Percentage of overdue balance
                                </SelectItem>
                            </SelectContent>
                        </Select>
                    </SettingsField>

                    <SettingsField
                        label={
                            data.late_fee_type === 'percentage'
                                ? 'Late Fee Percentage (%)'
                                : 'Late Fee Amount'
                        }
                        htmlFor="late_fee_value"
                        error={errors.late_fee_value}
                    >
                        <Input
                            id="late_fee_value"
                            type="number"
                            step="0.01"
                            min={0}
                            disabled={data.late_fee_type === 'none'}
                            value={data.late_fee_value}
                            onChange={(event) =>
                                setData(
                                    'late_fee_value',
                                    Number(event.target.value),
                                )
                            }
                            className="h-10 rounded-lg"
                        />
                    </SettingsField>
                </div>

                <SettingsToggleRow
                    id="auto_suspend_overdue"
                    label="Automatically suspend overdue subscribers after grace period"
                    description="Disconnect or throttle PPPoE access on the router once the grace period expires."
                    checked={data.auto_suspend_overdue}
                    onCheckedChange={(checked) =>
                        setData('auto_suspend_overdue', checked)
                    }
                />

                {data.auto_suspend_overdue && (
                    <div className="space-y-4 rounded-lg border border-border bg-muted/20 p-4">
                        <div className="grid gap-5 sm:grid-cols-3">
                            <SettingsField
                                label="Overdue MikroTik Method"
                                htmlFor="overdue_suspension_mode"
                                error={errors.overdue_suspension_mode}
                            >
                                <Select
                                    value={data.overdue_suspension_mode}
                                    onValueChange={(
                                        value: BillingSettings['overdue_suspension_mode'],
                                    ) =>
                                        setData(
                                            'overdue_suspension_mode',
                                            value,
                                        )
                                    }
                                >
                                    <SelectTrigger
                                        id="overdue_suspension_mode"
                                        className="h-10 w-full rounded-lg"
                                    >
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="switch_profile">
                                            Switch to Disconnection /
                                            Walled-Garden PPP Profile
                                        </SelectItem>
                                        <SelectItem value="disable_secret">
                                            Disable PPPoE Secret (disabled=yes)
                                        </SelectItem>
                                    </SelectContent>
                                </Select>
                            </SettingsField>

                            <SettingsField
                                label="Disconnection PPP Profile Name"
                                htmlFor="overdue_suspended_profile_name"
                                description="Automatically excluded from Internet Plan imports."
                                error={errors.overdue_suspended_profile_name}
                            >
                                <Input
                                    id="overdue_suspended_profile_name"
                                    disabled={
                                        data.overdue_suspension_mode !==
                                        'switch_profile'
                                    }
                                    value={data.overdue_suspended_profile_name}
                                    onChange={(event) =>
                                        setData(
                                            'overdue_suspended_profile_name',
                                            event.target.value,
                                        )
                                    }
                                    placeholder="PaymentDisconnection"
                                    className="h-10 rounded-lg font-mono"
                                />
                            </SettingsField>

                            <SettingsField
                                label="Daily Auto-Disconnect Time"
                                htmlFor="auto_disconnect_time"
                                description="24-hour schedule time for automatic overdue cut-off."
                                error={errors.auto_disconnect_time}
                            >
                                <Input
                                    id="auto_disconnect_time"
                                    type="time"
                                    value={data.auto_disconnect_time || '07:00'}
                                    onChange={(event) =>
                                        setData(
                                            'auto_disconnect_time',
                                            event.target.value,
                                        )
                                    }
                                    className="h-10 rounded-lg font-mono"
                                />
                            </SettingsField>
                        </div>

                        {data.overdue_suspension_mode === 'switch_profile' &&
                            routers.length > 0 && (
                                <div className="space-y-2 border-t pt-3">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <Select
                                            value={selectedProfileRouterId}
                                            onValueChange={
                                                setSelectedProfileRouterId
                                            }
                                        >
                                            <SelectTrigger className="h-8 w-52 text-xs">
                                                <SelectValue placeholder="Choose router" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {routers.map((r) => (
                                                    <SelectItem
                                                        key={r.id}
                                                        value={String(r.id)}
                                                    >
                                                        {r.name}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>

                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            disabled={
                                                loadingProfiles ||
                                                !selectedProfileRouterId
                                            }
                                            onClick={() =>
                                                void handleFetchProfiles()
                                            }
                                            className="h-8 gap-1.5 text-xs"
                                        >
                                            <RefreshCw
                                                className={`size-3.5 ${loadingProfiles ? 'animate-spin' : ''}`}
                                            />
                                            {loadingProfiles
                                                ? 'Fetching Profiles...'
                                                : 'Load Profiles from MikroTik'}
                                        </Button>

                                        {discoveredProfiles.length > 0 && (
                                            <Select
                                                value={
                                                    data.overdue_suspended_profile_name
                                                }
                                                onValueChange={(val) =>
                                                    setData(
                                                        'overdue_suspended_profile_name',
                                                        val,
                                                    )
                                                }
                                            >
                                                <SelectTrigger className="h-8 w-64 font-mono text-xs">
                                                    <SelectValue placeholder="Pick a MikroTik PPP profile" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {discoveredProfiles.map(
                                                        (profile) => (
                                                            <SelectItem
                                                                key={
                                                                    profile.name
                                                                }
                                                                value={
                                                                    profile.name
                                                                }
                                                            >
                                                                {profile.name}
                                                                {profile.remote_address
                                                                    ? ` (${profile.remote_address})`
                                                                    : ''}
                                                            </SelectItem>
                                                        ),
                                                    )}
                                                </SelectContent>
                                            </Select>
                                        )}
                                    </div>

                                    {profileFetchError && (
                                        <p className="text-xs text-rose-600 dark:text-rose-400">
                                            {profileFetchError}
                                        </p>
                                    )}
                                </div>
                            )}
                    </div>
                )}

                <SettingsField
                    label="Statement of Account Footer Notes"
                    htmlFor="statement_footer_notes"
                    description="Payment channels, bank account details, or reminders printed at the bottom of SOA PDFs."
                    error={errors.statement_footer_notes}
                >
                    <textarea
                        id="statement_footer_notes"
                        rows={3}
                        value={data.statement_footer_notes}
                        onChange={(event) =>
                            setData(
                                'statement_footer_notes',
                                event.target.value,
                            )
                        }
                        placeholder="Pay via GCash, Maya, or bank transfer. Please include your Account Number as reference."
                        className="flex w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
                    />
                </SettingsField>
            </SettingsCard>

            <SettingsSaveBar processing={processing} />
        </form>
    );
}
