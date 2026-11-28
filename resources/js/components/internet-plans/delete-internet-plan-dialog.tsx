import { router, useForm } from '@inertiajs/react';
import { AlertTriangle, Archive, Trash2 } from 'lucide-react';
import type { FormEvent } from 'react';
import { useState } from 'react';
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
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { destroy, toggleActive } from '@/routes/internet-plans';
import type { InternetPlanRecord } from '@/types/internet-plans';

export function DeleteInternetPlanDialog({
    plan,
    allPlans,
    open,
    onOpenChange,
}: {
    plan: InternetPlanRecord | null;
    allPlans: InternetPlanRecord[];
    open: boolean;
    onOpenChange: (open: boolean) => void;
}) {
    const [reassignToPlanId, setReassignToPlanId] = useState<string>('');
    const [deleteFromRouter, setDeleteFromRouter] = useState(false);

    const form = useForm({
        reassign_to_plan_id: '' as string | number,
        delete_from_router: false,
    });

    const hasSubscribers = (plan?.subscribers_count ?? 0) > 0;
    const replacementPlans = allPlans.filter(
        (candidate) => candidate.id !== plan?.id && candidate.is_active,
    );

    const handleMarkInactive = () => {
        if (!plan) {
            return;
        }

        router.post(
            toggleActive.url(plan.id),
            {},
            {
                preserveScroll: true,
                onSuccess: () => onOpenChange(false),
            },
        );
    };

    const handleDelete = (event: FormEvent) => {
        event.preventDefault();

        if (!plan) {
            return;
        }

        form.transform(() => ({
            reassign_to_plan_id:
                hasSubscribers && reassignToPlanId
                    ? Number(reassignToPlanId)
                    : null,
            delete_from_router: deleteFromRouter,
        }));

        form.delete(destroy.url(plan.id), {
            preserveScroll: true,
            onSuccess: () => {
                setReassignToPlanId('');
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
                    setReassignToPlanId('');
                    setDeleteFromRouter(false);
                    form.clearErrors();
                }
                onOpenChange(nextOpen);
            }}
        >
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Trash2 className="size-5 text-rose-600" />
                        Delete Internet Plan
                    </DialogTitle>
                    <DialogDescription>
                        {plan ? (
                            <>
                                Delete{' '}
                                <span className="font-medium text-foreground">
                                    {plan.name} ({plan.mikrotik_profile_name})
                                </span>
                                .
                            </>
                        ) : null}
                    </DialogDescription>
                </DialogHeader>

                <form onSubmit={handleDelete} className="space-y-4">
                    {hasSubscribers && plan && (
                        <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50/70 p-4 text-sm dark:border-amber-900/60 dark:bg-amber-950/30">
                            <div className="flex items-start gap-2 text-amber-900 dark:text-amber-200">
                                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                                <div>
                                    <p className="font-medium">
                                        {plan.subscribers_count} subscriber(s)
                                        are currently assigned to this plan.
                                    </p>
                                    <p className="mt-1 text-xs text-amber-800/80 dark:text-amber-300/80">
                                        You can mark this plan Inactive (legacy)
                                        to keep existing subscribers untouched,
                                        or select a replacement plan to reassign
                                        them before deleting.
                                    </p>
                                </div>
                            </div>

                            {plan.is_active && (
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={handleMarkInactive}
                                    className="gap-1.5 border-amber-300 bg-white dark:border-amber-800 dark:bg-slate-900"
                                >
                                    <Archive className="size-3.5" />
                                    Mark Plan Inactive Instead
                                </Button>
                            )}

                            <div className="grid gap-1.5 pt-1">
                                <Label htmlFor="reassign-plan-select">
                                    Reassign Subscribers To *
                                </Label>
                                <Select
                                    value={reassignToPlanId}
                                    onValueChange={setReassignToPlanId}
                                >
                                    <SelectTrigger id="reassign-plan-select">
                                        <SelectValue placeholder="Choose replacement plan" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {replacementPlans.map((candidate) => (
                                            <SelectItem
                                                key={candidate.id}
                                                value={String(candidate.id)}
                                            >
                                                {candidate.name} (
                                                {
                                                    candidate.mikrotik_profile_name
                                                }
                                                )
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <InputError
                                    message={form.errors.reassign_to_plan_id}
                                />
                            </div>
                        </div>
                    )}

                    <label
                        htmlFor="delete-profile-from-router"
                        className="flex cursor-pointer items-start gap-3 rounded-lg border border-rose-200 bg-rose-50/60 p-3.5 text-sm dark:border-rose-900/60 dark:bg-rose-950/30"
                    >
                        <Checkbox
                            id="delete-profile-from-router"
                            checked={deleteFromRouter}
                            onCheckedChange={(checked) =>
                                setDeleteFromRouter(checked === true)
                            }
                            className="mt-0.5"
                        />
                        <div className="space-y-1">
                            <div className="font-medium text-rose-800 dark:text-rose-200">
                                Also remove /ppp/profile from MikroTik router(s)
                            </div>
                            <p className="text-xs text-rose-700/85 dark:text-rose-300/80">
                                Leave unchecked to keep the RouterOS profile
                                intact and only delete it from the billing
                                catalog.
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
                            disabled={
                                form.processing ||
                                (hasSubscribers && !reassignToPlanId)
                            }
                        >
                            {form.processing
                                ? 'Deleting...'
                                : hasSubscribers
                                  ? 'Reassign & Delete Plan'
                                  : 'Delete Plan'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
