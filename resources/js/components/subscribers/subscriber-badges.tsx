import {
    AlertTriangle,
    CheckCircle2,
    Clock,
    Gift,
    RefreshCw,
    Slash,
    Wifi,
    WifiOff,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import type {
    LiveSessionEntry,
    SubscriberBillingTypeValue,
    SubscriberStatusValue,
    SubscriberSyncStatusValue,
} from '@/types/subscribers';

export function SubscriberStatusBadge({
    status,
}: {
    status: SubscriberStatusValue;
}) {
    const styles: Record<SubscriberStatusValue, string> = {
        active: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300',
        pending_onboarding:
            'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-300',
        suspended:
            'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300',
        disconnected:
            'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400',
        ignored:
            'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-500',
    };

    const labels: Record<SubscriberStatusValue, string> = {
        active: 'Active',
        pending_onboarding: 'Waiting List',
        suspended: 'Suspended',
        disconnected: 'Disconnected',
        ignored: 'Ignored',
    };

    return (
        <Badge
            variant="outline"
            className={cn('gap-1.5 font-medium', styles[status])}
        >
            {status === 'pending_onboarding' && <Clock className="size-3" />}
            {status === 'ignored' && <Slash className="size-3" />}
            {labels[status]}
        </Badge>
    );
}

export function BillingTypeBadge({
    billingType,
}: {
    billingType: SubscriberBillingTypeValue;
}) {
    if (billingType === 'complimentary') {
        return (
            <Badge
                variant="outline"
                className="gap-1 border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-900/60 dark:bg-violet-950/50 dark:text-violet-300"
            >
                <Gift className="size-3" />
                Free / Employee
            </Badge>
        );
    }

    return null;
}

export function SyncStatusBadge({
    syncStatus,
    errorMessage,
    onRetry,
    retrying = false,
}: {
    syncStatus: SubscriberSyncStatusValue;
    errorMessage?: string | null;
    onRetry?: () => void;
    retrying?: boolean;
}) {
    if (syncStatus === 'synced') {
        return (
            <span className="inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="size-3.5" />
                Synced
            </span>
        );
    }

    if (syncStatus === 'failed') {
        return (
            <div className="inline-flex items-center gap-1.5">
                <Tooltip>
                    <TooltipTrigger asChild>
                        <span className="inline-flex cursor-help items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
                            <AlertTriangle className="size-3" />
                            Sync Error
                        </span>
                    </TooltipTrigger>
                    <TooltipContent className="max-w-xs">
                        {errorMessage ||
                            'Could not sync PPPoE secret to router.'}
                    </TooltipContent>
                </Tooltip>
                {onRetry && (
                    <button
                        type="button"
                        onClick={onRetry}
                        disabled={retrying}
                        title="Retry Sync to MikroTik"
                        className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                        <RefreshCw
                            className={cn('size-3', retrying && 'animate-spin')}
                        />
                        Retry
                    </button>
                )}
            </div>
        );
    }

    if (syncStatus === 'pending') {
        return (
            <span className="inline-flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400">
                <RefreshCw className="size-3 animate-spin" />
                Pending
            </span>
        );
    }

    return <span className="text-xs text-muted-foreground">Not Synced</span>;
}

export function LiveSessionCell({
    loading,
    session,
    routerError,
}: {
    loading: boolean;
    session: LiveSessionEntry | undefined;
    routerError?: string;
}) {
    if (loading) {
        return (
            <div className="flex animate-pulse flex-col gap-1">
                <div className="h-4 w-16 rounded bg-slate-200 dark:bg-slate-800" />
                <div className="h-3 w-24 rounded bg-slate-100 dark:bg-slate-800/70" />
            </div>
        );
    }

    if (routerError) {
        return (
            <Tooltip>
                <TooltipTrigger asChild>
                    <span className="inline-flex cursor-help items-center gap-1 text-xs text-amber-600 dark:text-amber-400">
                        <AlertTriangle className="size-3.5" />
                        Router unreachable
                    </span>
                </TooltipTrigger>
                <TooltipContent className="max-w-xs">
                    {routerError}
                </TooltipContent>
            </Tooltip>
        );
    }

    if (!session) {
        return (
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-400 dark:text-slate-500">
                <WifiOff className="size-3.5" />
                Offline
            </span>
        );
    }

    return (
        <div className="flex flex-col gap-0.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                <span className="size-2 rounded-full bg-emerald-500" />
                <Wifi className="size-3.5" />
                Online · {session.uptime}
            </span>
            <span className="font-mono text-[11px] text-muted-foreground">
                {session.address || 'No IP'}
                {session.caller_id ? ` · ${session.caller_id}` : ''}
            </span>
        </div>
    );
}
