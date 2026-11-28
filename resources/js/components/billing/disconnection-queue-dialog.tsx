import { Link, router } from '@inertiajs/react';
import {
    CheckCircle2,
    Clock,
    History,
    RefreshCw,
    ShieldAlert,
    ShieldCheck,
    XCircle,
} from 'lucide-react';
import { useEffect, useState } from 'react';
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
import { cn } from '@/lib/utils';
import { disconnectionQueue, enforceOverdue } from '@/routes/billing';
import { show as subscriberShow } from '@/routes/subscribers';
import type { DisconnectionQueueResponse } from '@/types/billing';
import { formatCurrency } from '@/types/subscribers';

export function DisconnectionQueueDialog({
    open,
    onOpenChange,
    routerId,
    currencyCode,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    routerId: number | null;
    currencyCode: string;
}) {
    const [activeTab, setActiveTab] = useState<'queue' | 'logs'>('queue');
    const [loading, setLoading] = useState(false);
    const [running, setRunning] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [payload, setPayload] = useState<DisconnectionQueueResponse | null>(
        null,
    );
    const [excludedIds, setExcludedIds] = useState<number[]>([]);

    const loadQueue = async () => {
        setLoading(true);
        setError(null);

        try {
            const url = routerId
                ? disconnectionQueue.url({ query: { router_id: routerId } })
                : disconnectionQueue.url();
            const response = await fetch(url, {
                headers: { Accept: 'application/json' },
            });

            if (!response.ok) {
                throw new Error('Failed to load auto-disconnection queue.');
            }

            const data = (await response.json()) as DisconnectionQueueResponse;
            setPayload(data);
            setExcludedIds([]);
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Unable to fetch disconnection queue.',
            );
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (open) {
            void loadQueue();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, routerId]);

    const toggleExclude = (subscriberId: number) => {
        setExcludedIds((prev) =>
            prev.includes(subscriberId)
                ? prev.filter((id) => id !== subscriberId)
                : [...prev, subscriberId],
        );
    };

    const readyItems =
        payload?.items.filter((item) => item.queue_status === 'ready') ?? [];
    const selectedToDisconnectCount = readyItems.filter(
        (item) => !excludedIds.includes(item.subscriber_id),
    ).length;

    const handleRunNow = () => {
        setRunning(true);
        router.post(
            enforceOverdue.url(),
            { exclude_subscriber_ids: excludedIds },
            {
                preserveScroll: true,
                onSuccess: () => {
                    void loadQueue();
                    setActiveTab('logs');
                },
                onFinish: () => setRunning(false),
            },
        );
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <ShieldAlert className="size-5 text-rose-600" />
                        Auto-Disconnection Queue &amp; Execution Log
                    </DialogTitle>
                    <DialogDescription>
                        {payload
                            ? `Daily schedule: ${payload.config.auto_disconnect_time} · Grace: ${payload.config.grace_period_days} day(s) · Target: ${
                                  payload.config.overdue_suspension_mode ===
                                  'switch_profile'
                                      ? `PPP Profile "${payload.config.overdue_suspended_profile_name}"`
                                      : 'Disable PPPoE Secret'
                              }`
                            : 'Preview overdue subscribers queued for MikroTik disconnection and review recent execution logs.'}
                    </DialogDescription>
                </DialogHeader>

                <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
                    <div className="flex items-center gap-1.5">
                        <Button
                            type="button"
                            size="sm"
                            variant={
                                activeTab === 'queue' ? 'secondary' : 'ghost'
                            }
                            onClick={() => setActiveTab('queue')}
                            className={cn(
                                'h-8 gap-1.5 text-xs',
                                activeTab === 'queue' &&
                                    'bg-[#edf3ff] font-medium text-[#1d63ed] dark:bg-blue-950/50 dark:text-blue-400',
                            )}
                        >
                            <ShieldAlert className="size-3.5" />
                            Cut-Off Queue ({payload?.items.length ?? 0})
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            variant={
                                activeTab === 'logs' ? 'secondary' : 'ghost'
                            }
                            onClick={() => setActiveTab('logs')}
                            className={cn(
                                'h-8 gap-1.5 text-xs',
                                activeTab === 'logs' &&
                                    'bg-[#edf3ff] font-medium text-[#1d63ed] dark:bg-blue-950/50 dark:text-blue-400',
                            )}
                        >
                            <History className="size-3.5" />
                            Execution Log ({payload?.logs.length ?? 0})
                        </Button>
                    </div>

                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={loading}
                        onClick={() => void loadQueue()}
                        className="h-8 gap-1.5 text-xs"
                    >
                        <RefreshCw
                            className={cn(
                                'size-3.5',
                                loading && 'animate-spin',
                            )}
                        />
                        Refresh
                    </Button>
                </div>

                {error && (
                    <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                        {error}
                    </div>
                )}

                {loading && !payload ? (
                    <div className="space-y-2 py-8 text-center text-sm text-muted-foreground">
                        Loading overdue queue...
                    </div>
                ) : activeTab === 'queue' ? (
                    <div className="space-y-4">
                        {payload && (
                            <div className="grid grid-cols-3 gap-3 text-xs">
                                <div className="rounded-lg border border-rose-200/80 bg-rose-50/50 p-3 dark:border-rose-900/50 dark:bg-rose-950/20">
                                    <div className="text-muted-foreground">
                                        Ready for Cut-Off
                                    </div>
                                    <div className="mt-1 text-lg font-semibold text-rose-600 dark:text-rose-400">
                                        {payload.summary.ready_count}
                                    </div>
                                </div>
                                <div className="rounded-lg border border-amber-200/80 bg-amber-50/50 p-3 dark:border-amber-900/50 dark:bg-amber-950/20">
                                    <div className="text-muted-foreground">
                                        Held (Promise to Pay)
                                    </div>
                                    <div className="mt-1 text-lg font-semibold text-amber-700 dark:text-amber-400">
                                        {payload.summary.held_count}
                                    </div>
                                </div>
                                <div className="rounded-lg border border-blue-200/80 bg-blue-50/50 p-3 dark:border-blue-900/50 dark:bg-blue-950/20">
                                    <div className="text-muted-foreground">
                                        VIP / Exempt
                                    </div>
                                    <div className="mt-1 text-lg font-semibold text-blue-700 dark:text-blue-400">
                                        {payload.summary.exempt_count}
                                    </div>
                                </div>
                            </div>
                        )}

                        {!payload || payload.items.length === 0 ? (
                            <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
                                No Active subscribers are currently past the
                                overdue grace period.
                            </div>
                        ) : (
                            <div className="overflow-x-auto rounded-lg border">
                                <table className="w-full text-left text-xs">
                                    <thead className="border-b bg-muted/40 text-[11px] text-muted-foreground uppercase">
                                        <tr>
                                            <th className="w-10 px-3 py-2">
                                                Cut
                                            </th>
                                            <th className="px-3 py-2">
                                                Subscriber
                                            </th>
                                            <th className="px-3 py-2">
                                                Overdue SOA
                                            </th>
                                            <th className="px-3 py-2 text-right">
                                                Balance
                                            </th>
                                            <th className="px-3 py-2">
                                                MikroTik Action
                                            </th>
                                            <th className="px-3 py-2">
                                                Status
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y">
                                        {payload.items.map((item) => {
                                            const isReady =
                                                item.queue_status === 'ready';
                                            const isChecked =
                                                isReady &&
                                                !excludedIds.includes(
                                                    item.subscriber_id,
                                                );

                                            return (
                                                <tr
                                                    key={item.subscriber_id}
                                                    className="hover:bg-muted/20"
                                                >
                                                    <td className="px-3 py-2.5">
                                                        <Checkbox
                                                            disabled={!isReady}
                                                            checked={isChecked}
                                                            onCheckedChange={() =>
                                                                toggleExclude(
                                                                    item.subscriber_id,
                                                                )
                                                            }
                                                        />
                                                    </td>
                                                    <td className="px-3 py-2.5">
                                                        <Link
                                                            href={subscriberShow(
                                                                item.subscriber_id,
                                                            )}
                                                            className="font-medium hover:underline"
                                                        >
                                                            {item.display_name}
                                                        </Link>
                                                        <div className="font-mono text-[11px] text-muted-foreground">
                                                            {
                                                                item.account_number
                                                            }{' '}
                                                            ·{' '}
                                                            {
                                                                item.pppoe_username
                                                            }
                                                        </div>
                                                    </td>
                                                    <td className="px-3 py-2.5">
                                                        <div className="font-mono font-medium">
                                                            {
                                                                item.invoice_number
                                                            }
                                                        </div>
                                                        <div className="text-[11px] text-rose-600 dark:text-rose-400">
                                                            Due {item.due_date}{' '}
                                                            (
                                                            {item.days_past_due}
                                                            d past due)
                                                        </div>
                                                    </td>
                                                    <td className="px-3 py-2.5 text-right font-mono font-semibold">
                                                        {formatCurrency(
                                                            item.balance_due,
                                                            currencyCode,
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-2.5">
                                                        <div className="font-mono text-[11px] font-medium">
                                                            {item.target_mode ===
                                                                'switch_profile' &&
                                                            item.target_profile
                                                                ? item.target_profile
                                                                : 'Disable Secret'}
                                                        </div>
                                                        <div className="text-[11px] text-muted-foreground">
                                                            {item.router_name}
                                                            {item.has_static_ip &&
                                                            item.target_mode ===
                                                                'switch_profile'
                                                                ? ' · Clears static IP'
                                                                : ''}
                                                        </div>
                                                    </td>
                                                    <td className="px-3 py-2.5">
                                                        {item.queue_status ===
                                                        'ready' ? (
                                                            <Badge
                                                                variant="outline"
                                                                className="border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
                                                            >
                                                                Ready
                                                            </Badge>
                                                        ) : item.queue_status ===
                                                          'held_promise_to_pay' ? (
                                                            <div>
                                                                <Badge
                                                                    variant="outline"
                                                                    className="gap-1 border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-300"
                                                                >
                                                                    <Clock className="size-3" />
                                                                    PTP until{' '}
                                                                    {
                                                                        item.promise_to_pay_until
                                                                    }
                                                                </Badge>
                                                                {item.promise_to_pay_note && (
                                                                    <div className="mt-0.5 text-[11px] text-muted-foreground">
                                                                        {
                                                                            item.promise_to_pay_note
                                                                        }
                                                                    </div>
                                                                )}
                                                            </div>
                                                        ) : (
                                                            <Badge
                                                                variant="outline"
                                                                className="gap-1 border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/50 dark:text-blue-300"
                                                            >
                                                                <ShieldCheck className="size-3" />
                                                                VIP Exempt
                                                            </Badge>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                ) : !payload || payload.logs.length === 0 ? (
                    <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
                        No disconnection or auto-reconnection events recorded
                        yet.
                    </div>
                ) : (
                    <div className="overflow-x-auto rounded-lg border">
                        <table className="w-full text-left text-xs">
                            <thead className="border-b bg-muted/40 text-[11px] text-muted-foreground uppercase">
                                <tr>
                                    <th className="px-3 py-2">Time</th>
                                    <th className="px-3 py-2">Subscriber</th>
                                    <th className="px-3 py-2">Action</th>
                                    <th className="px-3 py-2">Profile</th>
                                    <th className="px-3 py-2">MikroTik Sync</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {payload.logs.map((log) => (
                                    <tr
                                        key={log.id}
                                        className="hover:bg-muted/20"
                                    >
                                        <td className="px-3 py-2.5 text-muted-foreground">
                                            <div>{log.created_at}</div>
                                            <div className="text-[11px]">
                                                {log.triggered_by_name}
                                            </div>
                                        </td>
                                        <td className="px-3 py-2.5">
                                            <div className="font-medium">
                                                {log.subscriber?.display_name ??
                                                    '—'}
                                            </div>
                                            <div className="font-mono text-[11px] text-muted-foreground">
                                                {log.subscriber
                                                    ?.pppoe_username ?? ''}
                                                {log.invoice_number
                                                    ? ` · ${log.invoice_number}`
                                                    : ''}
                                            </div>
                                        </td>
                                        <td className="px-3 py-2.5">
                                            <Badge
                                                variant="outline"
                                                className={cn(
                                                    log.action.includes(
                                                        'reconnect',
                                                    )
                                                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300'
                                                        : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300',
                                                )}
                                            >
                                                {log.action_label}
                                            </Badge>
                                        </td>
                                        <td className="px-3 py-2.5 font-mono text-[11px]">
                                            {log.profile_applied ??
                                                (log.suspension_mode ===
                                                'disable_secret'
                                                    ? 'disabled=yes'
                                                    : '—')}
                                        </td>
                                        <td className="px-3 py-2.5">
                                            <div className="flex items-center gap-1.5">
                                                {log.router_synced ? (
                                                    <CheckCircle2 className="size-3.5 text-emerald-600" />
                                                ) : (
                                                    <XCircle className="size-3.5 text-rose-600" />
                                                )}
                                                <span className="max-w-xs truncate text-[11px] text-muted-foreground">
                                                    {log.message}
                                                </span>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

                <DialogFooter className="gap-2">
                    <Button
                        type="button"
                        variant="outline"
                        onClick={() => onOpenChange(false)}
                    >
                        Close
                    </Button>
                    {activeTab === 'queue' && (
                        <Button
                            type="button"
                            variant="destructive"
                            disabled={running || loading}
                            onClick={handleRunNow}
                            className="gap-1.5"
                        >
                            <ShieldAlert className="size-4" />
                            {running
                                ? 'Applying Disconnections...'
                                : selectedToDisconnectCount > 0
                                  ? `Run Overdue Check & Disconnect (${selectedToDisconnectCount})`
                                  : 'Run Overdue & Late Fee Check'}
                        </Button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
