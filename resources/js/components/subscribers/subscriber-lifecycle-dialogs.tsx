import { useForm } from '@inertiajs/react';
import { AlertTriangle, Ban, Trash2 } from 'lucide-react';
import type { FormEvent } from 'react';
import { useEffect, useState } from 'react';
import InputError from '@/components/input-error';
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
import { destroy, suspend } from '@/routes/subscribers';
import type { SubscriberRecord } from '@/types/subscribers';

export function SuspendSubscriberDialog({
    subscriber,
    open,
    onOpenChange,
    defaultMode = 'switch_profile',
    defaultProfile = 'PaymentDisconnection',
}: {
    subscriber: SubscriberRecord | null;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    defaultMode?: 'disable_secret' | 'switch_profile';
    defaultProfile?: string;
}) {
    const form = useForm({
        suspension_mode: (subscriber?.suspension_mode ?? defaultMode) as string,
        suspended_profile_name:
            subscriber?.suspended_profile_name ||
            defaultProfile ||
            'PaymentDisconnection',
        suspended_reason: subscriber?.suspended_reason || 'Overdue statement',
    });

    useEffect(() => {
        if (!open) {
            return;
        }
        form.clearErrors();
        form.setData({
            suspension_mode: (subscriber?.suspension_mode ??
                defaultMode) as string,
            suspended_profile_name:
                subscriber?.suspended_profile_name ||
                defaultProfile ||
                'PaymentDisconnection',
            suspended_reason:
                subscriber?.suspended_reason || 'Overdue statement',
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, subscriber?.id, defaultMode, defaultProfile]);

    const handleSubmit = (event: FormEvent) => {
        event.preventDefault();

        if (!subscriber) {
            return;
        }

        form.post(suspend.url(subscriber.id), {
            preserveScroll: true,
            onSuccess: () => onOpenChange(false),
        });
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Ban className="size-5 text-rose-600" />
                        Suspend Subscriber
                    </DialogTitle>
                    <DialogDescription>
                        Suspend{' '}
                        <span className="font-medium text-foreground">
                            {subscriber?.display_name} (
                            {subscriber?.pppoe_username})
                        </span>{' '}
                        and kick any active PPPoE session immediately.
                    </DialogDescription>
                </DialogHeader>

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="grid gap-2">
                        <Label htmlFor="suspension-mode">
                            MikroTik Suspension Method
                        </Label>
                        <Select
                            value={form.data.suspension_mode}
                            onValueChange={(val) =>
                                form.setData('suspension_mode', val)
                            }
                        >
                            <SelectTrigger id="suspension-mode">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="disable_secret">
                                    Disable PPPoE Secret (disabled=yes)
                                </SelectItem>
                                <SelectItem value="switch_profile">
                                    Switch to Suspended / Walled-Garden PPP
                                    Profile
                                </SelectItem>
                            </SelectContent>
                        </Select>
                        <InputError message={form.errors.suspension_mode} />
                    </div>

                    {form.data.suspension_mode === 'switch_profile' && (
                        <div className="grid gap-2">
                            <Label htmlFor="suspended-profile">
                                MikroTik Suspended Profile Name
                            </Label>
                            <Input
                                id="suspended-profile"
                                value={form.data.suspended_profile_name}
                                onChange={(e) =>
                                    form.setData(
                                        'suspended_profile_name',
                                        e.target.value,
                                    )
                                }
                                placeholder="e.g. expired or suspended"
                            />
                            <p className="text-xs text-muted-foreground">
                                Keeps PPPoE authenticated on this profile so the
                                ONU stays reachable while restricting internet.
                            </p>
                            <InputError
                                message={form.errors.suspended_profile_name}
                            />
                        </div>
                    )}

                    <div className="grid gap-2">
                        <Label htmlFor="suspended-reason">
                            Reason (Optional)
                        </Label>
                        <Input
                            id="suspended-reason"
                            value={form.data.suspended_reason}
                            onChange={(e) =>
                                form.setData('suspended_reason', e.target.value)
                            }
                            placeholder="e.g. Overdue statement"
                        />
                        <InputError message={form.errors.suspended_reason} />
                    </div>

                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => onOpenChange(false)}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            variant="destructive"
                            disabled={form.processing}
                        >
                            {form.processing
                                ? 'Suspending...'
                                : 'Suspend & Kick Session'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

export function DeleteSubscriberDialog({
    subscriber,
    open,
    onOpenChange,
}: {
    subscriber: SubscriberRecord | null;
    open: boolean;
    onOpenChange: (open: boolean) => void;
}) {
    const [deleteFromRouter, setDeleteFromRouter] = useState(false);
    const form = useForm({
        delete_from_router: false,
    });

    const handleDelete = (event: FormEvent) => {
        event.preventDefault();

        if (!subscriber) {
            return;
        }

        form.transform(() => ({
            delete_from_router: deleteFromRouter,
        }));

        form.delete(destroy.url(subscriber.id), {
            preserveScroll: true,
            onSuccess: () => {
                setDeleteFromRouter(false);
                onOpenChange(false);
            },
        });
    };

    return (
        <Dialog
            open={open}
            onOpenChange={(nextOpen) => {
                if (!nextOpen) {
                    setDeleteFromRouter(false);
                }
                onOpenChange(nextOpen);
            }}
        >
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Trash2 className="size-5 text-rose-600" />
                        Archive / Delete Subscriber
                    </DialogTitle>
                    <DialogDescription>
                        Archive{' '}
                        <span className="font-medium text-foreground">
                            {subscriber?.account_number} —{' '}
                            {subscriber?.display_name}
                        </span>
                        . By default, their PPPoE secret on MikroTik is left
                        untouched to prevent accidental outages.
                    </DialogDescription>
                </DialogHeader>

                <form onSubmit={handleDelete} className="space-y-4">
                    <label
                        htmlFor="delete-from-router"
                        className="flex cursor-pointer items-start gap-3 rounded-lg border border-rose-200 bg-rose-50/70 p-3.5 text-sm dark:border-rose-900/60 dark:bg-rose-950/30"
                    >
                        <Checkbox
                            id="delete-from-router"
                            checked={deleteFromRouter}
                            onCheckedChange={(checked) =>
                                setDeleteFromRouter(checked === true)
                            }
                            className="mt-0.5"
                        />
                        <div className="space-y-1">
                            <div className="flex items-center gap-1.5 font-medium text-rose-800 dark:text-rose-200">
                                <AlertTriangle className="size-4" />
                                Also remove /ppp/secret from MikroTik router
                            </div>
                            <p className="text-xs text-rose-700/90 dark:text-rose-300/80">
                                Permanently deletes PPPoE secret{' '}
                                <code className="font-mono font-semibold">
                                    {subscriber?.pppoe_username}
                                </code>{' '}
                                and disconnects any active session on{' '}
                                {subscriber?.router?.name ?? 'the router'}.
                            </p>
                        </div>
                    </label>

                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => onOpenChange(false)}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            variant="destructive"
                            disabled={form.processing}
                        >
                            {form.processing
                                ? 'Deleting...'
                                : deleteFromRouter
                                  ? 'Archive & Remove from Router'
                                  : 'Archive Locally Only'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
