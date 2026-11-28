import { Link } from '@inertiajs/react';
import { Bell, CheckCheck } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

export type AppNotificationCategory =
    | 'billing'
    | 'network'
    | 'subscriber'
    | 'system';

export type AppNotification = {
    id: string;
    title: string;
    message: string;
    category: AppNotificationCategory;
    href?: string | null;
    read_at: string | null;
    created_at: string;
};

type NotificationBellProps = {
    notifications?: AppNotification[];
    unreadCount?: number;
    onMarkAllRead?: () => void;
    onMarkRead?: (id: string) => void;
};

export function NotificationBell({
    notifications = [],
    unreadCount = 0,
    onMarkAllRead,
    onMarkRead,
}: NotificationBellProps) {
    const [tab, setTab] = useState<'all' | 'unread'>('all');

    const visibleNotifications =
        tab === 'unread'
            ? notifications.filter((item) => item.read_at === null)
            : notifications;

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="relative size-8 text-muted-foreground hover:text-foreground"
                    aria-label={
                        unreadCount > 0
                            ? `Notifications (${unreadCount} unread)`
                            : 'Notifications'
                    }
                >
                    <Bell className="size-[18px]" />
                    {unreadCount > 0 && (
                        <span className="absolute top-1 right-1 flex size-4 items-center justify-center rounded-full bg-rose-600 text-[10px] font-semibold text-white tabular-nums">
                            {unreadCount > 9 ? '9+' : unreadCount}
                        </span>
                    )}
                </Button>
            </DropdownMenuTrigger>

            <DropdownMenuContent
                align="end"
                className="w-80 overflow-hidden p-0 sm:w-96"
            >
                <div className="flex items-center justify-between border-b px-4 py-3">
                    <div className="flex items-center gap-2">
                        <h3 className="text-sm font-semibold">Notifications</h3>
                        {unreadCount > 0 && (
                            <span className="rounded-full bg-blue-50 px-1.5 py-0.5 text-[11px] font-medium text-blue-700 tabular-nums dark:bg-blue-950/60 dark:text-blue-300">
                                {unreadCount}
                            </span>
                        )}
                    </div>
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={unreadCount === 0 || !onMarkAllRead}
                        onClick={onMarkAllRead}
                        className="h-7 gap-1 px-2 text-xs text-muted-foreground"
                    >
                        <CheckCheck className="size-3.5" />
                        Mark all read
                    </Button>
                </div>

                <div className="flex items-center gap-1 border-b px-3 py-1.5">
                    {(
                        [
                            ['all', 'All'],
                            ['unread', 'Unread'],
                        ] as const
                    ).map(([key, label]) => (
                        <button
                            key={key}
                            type="button"
                            onClick={() => setTab(key)}
                            className={cn(
                                'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                                tab === key
                                    ? 'bg-[#edf3ff] text-[#1d63ed] dark:bg-blue-950/50 dark:text-blue-400'
                                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                            )}
                        >
                            {label}
                        </button>
                    ))}
                </div>

                {visibleNotifications.length === 0 ? (
                    <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
                        <div className="mb-3 flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
                            <Bell className="size-5" />
                        </div>
                        <p className="text-sm font-medium">
                            You&apos;re all caught up
                        </p>
                        <p className="mt-1 max-w-[260px] text-xs text-muted-foreground">
                            {tab === 'unread'
                                ? 'You have no unread notifications right now.'
                                : 'Router alerts, payment confirmations, and subscriber requests will appear here.'}
                        </p>
                    </div>
                ) : (
                    <div className="max-h-80 divide-y overflow-y-auto">
                        {visibleNotifications.map((item) => {
                            const content = (
                                <div
                                    className={cn(
                                        'flex flex-col gap-0.5 px-4 py-3 text-left transition-colors hover:bg-muted/50',
                                        item.read_at === null &&
                                            'bg-blue-50/40 dark:bg-blue-950/20',
                                    )}
                                >
                                    <div className="flex items-start justify-between gap-2">
                                        <span className="text-xs font-medium text-foreground">
                                            {item.title}
                                        </span>
                                        {item.read_at === null && (
                                            <span className="mt-1 size-2 shrink-0 rounded-full bg-blue-600" />
                                        )}
                                    </div>
                                    <p className="text-xs text-muted-foreground">
                                        {item.message}
                                    </p>
                                    <span className="mt-0.5 text-[11px] text-muted-foreground/80">
                                        {item.created_at}
                                    </span>
                                </div>
                            );

                            if (item.href) {
                                return (
                                    <Link
                                        key={item.id}
                                        href={item.href}
                                        onClick={() => onMarkRead?.(item.id)}
                                        className="block"
                                    >
                                        {content}
                                    </Link>
                                );
                            }

                            return (
                                <button
                                    key={item.id}
                                    type="button"
                                    onClick={() => onMarkRead?.(item.id)}
                                    className="block w-full"
                                >
                                    {content}
                                </button>
                            );
                        })}
                    </div>
                )}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
