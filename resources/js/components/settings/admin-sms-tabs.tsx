import { useForm } from '@inertiajs/react';
import type { FormEvent } from 'react';
import Heading from '@/components/heading';
import InputError from '@/components/input-error';
import PasswordInput from '@/components/password-input';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { update as updateSettings } from '@/routes/settings';
import type {
    RolesPermissionsSettings,
    SmsGatewaySettings,
    UserManagementSettings,
} from '@/types/settings';

export function SmsGatewayTabForm({
    initialValues,
}: {
    initialValues: SmsGatewaySettings;
}) {
    const form = useForm({
        sms_provider: initialValues.sms_provider,
        sms_sender_name: initialValues.sms_sender_name,
        sms_api_url: initialValues.sms_api_url,
        sms_api_key: '',
        clear_sms_api_key: false,
        send_statement_sms: initialValues.send_statement_sms,
        send_payment_receipt_sms: initialValues.send_payment_receipt_sms,
        send_overdue_reminder_sms: initialValues.send_overdue_reminder_sms,
    });

    const handleSubmit = (event: FormEvent) => {
        event.preventDefault();
        form.post(updateSettings.url('sms-gateway'), {
            preserveScroll: true,
        });
    };

    return (
        <form onSubmit={handleSubmit} className="max-w-2xl space-y-6">
            <Heading
                variant="small"
                title="SMS Gateway"
                description="Configure your SMS provider for billing statements, payment receipts, overdue reminders, and outage advisories."
            />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="grid gap-1.5">
                    <Label htmlFor="sms-provider">SMS Provider</Label>
                    <Select
                        value={form.data.sms_provider}
                        onValueChange={(val) =>
                            form.setData(
                                'sms_provider',
                                val as SmsGatewaySettings['sms_provider'],
                            )
                        }
                    >
                        <SelectTrigger id="sms-provider">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="disabled">Disabled</SelectItem>
                            <SelectItem value="semaphore">
                                Semaphore (PH)
                            </SelectItem>
                            <SelectItem value="twilio">Twilio</SelectItem>
                            <SelectItem value="http_webhook">
                                Custom HTTP / GSM Gateway
                            </SelectItem>
                        </SelectContent>
                    </Select>
                    <InputError message={form.errors.sms_provider} />
                </div>

                <div className="grid gap-1.5">
                    <Label htmlFor="sms-sender">Sender Name / ID</Label>
                    <Input
                        id="sms-sender"
                        value={form.data.sms_sender_name}
                        onChange={(e) =>
                            form.setData('sms_sender_name', e.target.value)
                        }
                        placeholder="e.g. MYISP"
                    />
                    <InputError message={form.errors.sms_sender_name} />
                </div>
            </div>

            {form.data.sms_provider === 'http_webhook' && (
                <div className="grid gap-1.5">
                    <Label htmlFor="sms-api-url">Gateway Endpoint URL</Label>
                    <Input
                        id="sms-api-url"
                        value={form.data.sms_api_url}
                        onChange={(e) =>
                            form.setData('sms_api_url', e.target.value)
                        }
                        placeholder="https://sms.example.com/api/send"
                    />
                    <InputError message={form.errors.sms_api_url} />
                </div>
            )}

            <div className="grid gap-1.5">
                <Label htmlFor="sms-api-key">
                    API Key / Token{' '}
                    {initialValues.has_sms_api_key
                        ? '(Stored securely — leave blank to keep)'
                        : ''}
                </Label>
                <PasswordInput
                    id="sms-api-key"
                    value={form.data.sms_api_key}
                    onChange={(e) =>
                        form.setData('sms_api_key', e.target.value)
                    }
                    placeholder={
                        initialValues.has_sms_api_key
                            ? '••••••••••••••••'
                            : 'Enter provider API key'
                    }
                />
                <InputError message={form.errors.sms_api_key} />

                {initialValues.has_sms_api_key && (
                    <label
                        htmlFor="clear-sms-key"
                        className="mt-1 flex cursor-pointer items-center gap-2 text-xs text-muted-foreground"
                    >
                        <Checkbox
                            id="clear-sms-key"
                            checked={form.data.clear_sms_api_key}
                            onCheckedChange={(checked) =>
                                form.setData(
                                    'clear_sms_api_key',
                                    checked === true,
                                )
                            }
                        />
                        Clear stored API key on save
                    </label>
                )}
            </div>

            <div className="space-y-3 rounded-lg border p-4">
                <p className="text-sm font-medium">Automated SMS Triggers</p>
                {(
                    [
                        [
                            'send_statement_sms',
                            'Send SMS when a new monthly Statement of Account (SOA) is generated',
                        ],
                        [
                            'send_payment_receipt_sms',
                            'Send SMS payment confirmation after cashier or online gateway payment',
                        ],
                        [
                            'send_overdue_reminder_sms',
                            'Send SMS reminders before due date and prior to overdue suspension',
                        ],
                    ] as const
                ).map(([field, label]) => (
                    <label
                        key={field}
                        htmlFor={field}
                        className="flex cursor-pointer items-center gap-2.5 text-sm"
                    >
                        <Checkbox
                            id={field}
                            checked={form.data[field]}
                            onCheckedChange={(checked) =>
                                form.setData(field, checked === true)
                            }
                        />
                        <span>{label}</span>
                    </label>
                ))}
            </div>

            <Button type="submit" disabled={form.processing}>
                {form.processing ? 'Saving...' : 'Save SMS Gateway Settings'}
            </Button>
        </form>
    );
}

export function UserManagementTabForm({
    initialValues,
}: {
    initialValues: UserManagementSettings;
}) {
    const form = useForm({
        allow_staff_self_registration:
            initialValues.allow_staff_self_registration,
        require_email_verification: initialValues.require_email_verification,
        default_staff_role: initialValues.default_staff_role,
    });

    const handleSubmit = (event: FormEvent) => {
        event.preventDefault();
        form.post(updateSettings.url('user-management'), {
            preserveScroll: true,
        });
    };

    return (
        <form onSubmit={handleSubmit} className="max-w-2xl space-y-6">
            <Heading
                variant="small"
                title="User Management"
                description="Control staff onboarding defaults, verification requirements, and default role assignments."
            />

            <div className="grid max-w-xs gap-1.5">
                <Label htmlFor="default-staff-role">Default Staff Role</Label>
                <Select
                    value={form.data.default_staff_role}
                    onValueChange={(val) =>
                        form.setData(
                            'default_staff_role',
                            val as UserManagementSettings['default_staff_role'],
                        )
                    }
                >
                    <SelectTrigger id="default-staff-role">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="admin">Administrator</SelectItem>
                        <SelectItem value="cashier">
                            Cashier / Billing
                        </SelectItem>
                        <SelectItem value="technician">
                            Field Technician
                        </SelectItem>
                        <SelectItem value="noc">NOC / Network Ops</SelectItem>
                    </SelectContent>
                </Select>
                <InputError message={form.errors.default_staff_role} />
            </div>

            <div className="space-y-3 rounded-lg border p-4">
                <label
                    htmlFor="allow-staff-self-reg"
                    className="flex cursor-pointer items-center gap-2.5 text-sm"
                >
                    <Checkbox
                        id="allow-staff-self-reg"
                        checked={form.data.allow_staff_self_registration}
                        onCheckedChange={(checked) =>
                            form.setData(
                                'allow_staff_self_registration',
                                checked === true,
                            )
                        }
                    />
                    <span>Allow new staff accounts to self-register</span>
                </label>

                <label
                    htmlFor="require-email-verify"
                    className="flex cursor-pointer items-center gap-2.5 text-sm"
                >
                    <Checkbox
                        id="require-email-verify"
                        checked={form.data.require_email_verification}
                        onCheckedChange={(checked) =>
                            form.setData(
                                'require_email_verification',
                                checked === true,
                            )
                        }
                    />
                    <span>
                        Require email verification before accessing billing and
                        subscriber tools
                    </span>
                </label>
            </div>

            <Button type="submit" disabled={form.processing}>
                {form.processing
                    ? 'Saving...'
                    : 'Save User Management Settings'}
            </Button>
        </form>
    );
}

export function RolesPermissionsTabForm({
    initialValues,
}: {
    initialValues: RolesPermissionsSettings;
}) {
    const form = useForm({
        restrict_cashiers_to_assigned_router:
            initialValues.restrict_cashiers_to_assigned_router,
        allow_technicians_to_edit_subscribers:
            initialValues.allow_technicians_to_edit_subscribers,
        allow_cashiers_to_void_transactions:
            initialValues.allow_cashiers_to_void_transactions,
    });

    const handleSubmit = (event: FormEvent) => {
        event.preventDefault();
        form.post(updateSettings.url('roles-permissions'), {
            preserveScroll: true,
        });
    };

    return (
        <form onSubmit={handleSubmit} className="max-w-2xl space-y-6">
            <Heading
                variant="small"
                title="Roles & Permissions"
                description="Configure default operational guardrails for cashiers, technicians, and router-scoped staff roles."
            />

            <div className="space-y-3 rounded-lg border p-4">
                {(
                    [
                        [
                            'restrict_cashiers_to_assigned_router',
                            'Restrict cashiers to subscribers under their assigned MikroTik router(s)',
                        ],
                        [
                            'allow_technicians_to_edit_subscribers',
                            'Allow field technicians to update subscriber FTTH hardware (ONU serial, NAP port, GPS)',
                        ],
                        [
                            'allow_cashiers_to_void_transactions',
                            'Allow cashiers to void posted payment transactions without admin approval',
                        ],
                    ] as const
                ).map(([field, label]) => (
                    <label
                        key={field}
                        htmlFor={field}
                        className="flex cursor-pointer items-center gap-2.5 text-sm"
                    >
                        <Checkbox
                            id={field}
                            checked={form.data[field]}
                            onCheckedChange={(checked) =>
                                form.setData(field, checked === true)
                            }
                        />
                        <span>{label}</span>
                    </label>
                ))}
            </div>

            <Button type="submit" disabled={form.processing}>
                {form.processing
                    ? 'Saving...'
                    : 'Save Roles & Permissions Settings'}
            </Button>
        </form>
    );
}
