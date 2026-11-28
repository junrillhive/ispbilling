import { cn } from '@/lib/utils';

type IconProps = {
    className?: string;
};

export function DashboardSidebarIcon({ className }: IconProps) {
    return (
        <svg
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
            className={cn('size-[18px] shrink-0', className)}
        >
            <rect
                x="2.5"
                y="3"
                width="15"
                height="14"
                rx="1.5"
                fill="#F8FAFC"
                stroke="#334155"
                strokeWidth="1.3"
            />
            <path
                d="M2.5 7.6H17.5M2.5 12.3H17.5M7.5 3V17M12.5 3V17"
                stroke="#64748B"
                strokeWidth="1.1"
            />
        </svg>
    );
}

export function MikrotikConfigSidebarIcon({ className }: IconProps) {
    return (
        <svg
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
            className={cn('size-[18px] shrink-0', className)}
        >
            <path
                d="M14.8 4.2a3.2 3.2 0 0 0-4.1 3.9l-6.1 6.1a1.4 1.4 0 0 0 2 2l6.1-6.1a3.2 3.2 0 0 0 3.9-4.1l-1.9 1.9-1.8-.4-.4-1.8 2.3-1.5Z"
                fill="#94A3B8"
                stroke="#334155"
                strokeWidth="1.2"
                strokeLinejoin="round"
            />
            <path
                d="M4.2 5.6 6.5 3.3l2.2 2.2-1.2 1.2 7.8 7.8a1.3 1.3 0 0 1-1.8 1.8L5.7 8.5 4.2 7V5.6Z"
                fill="#64748B"
                stroke="#1E293B"
                strokeWidth="1.1"
                strokeLinejoin="round"
            />
        </svg>
    );
}

export function InternetPlansSidebarIcon({ className }: IconProps) {
    return (
        <svg
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
            className={cn('size-[18px] shrink-0', className)}
        >
            <circle
                cx="10"
                cy="10"
                r="7.5"
                fill="#22D3EE"
                stroke="#0F172A"
                strokeWidth="1.3"
            />
            <ellipse
                cx="10"
                cy="10"
                rx="3.6"
                ry="7.5"
                stroke="#0369A1"
                strokeWidth="1.1"
            />
            <path
                d="M2.8 10h14.4M3.8 6.8h12.4M3.8 13.2h12.4M10 2.5v15"
                stroke="#0369A1"
                strokeWidth="1"
            />
            <circle
                cx="10"
                cy="10"
                r="7.5"
                stroke="#0F172A"
                strokeWidth="1.3"
            />
        </svg>
    );
}

export function SubscribersSidebarIcon({ className }: IconProps) {
    return (
        <svg
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
            className={cn('size-[18px] shrink-0', className)}
        >
            <circle
                cx="12.8"
                cy="6.8"
                r="2.6"
                fill="#64748B"
                stroke="#0F172A"
                strokeWidth="1.2"
            />
            <path
                d="M9.2 15.8c0-2.1 1.7-3.6 3.8-3.6 2 0 3.7 1.5 3.7 3.6v.7H9.2v-.7Z"
                fill="#64748B"
                stroke="#0F172A"
                strokeWidth="1.2"
                strokeLinejoin="round"
            />
            <circle
                cx="7.5"
                cy="7.3"
                r="2.9"
                fill="#475569"
                stroke="#0F172A"
                strokeWidth="1.2"
            />
            <path
                d="M2.8 16.2c0-2.4 2.1-4 4.7-4s4.7 1.6 4.7 4v.8H2.8v-.8Z"
                fill="#475569"
                stroke="#0F172A"
                strokeWidth="1.2"
                strokeLinejoin="round"
            />
        </svg>
    );
}

export function BillingSidebarIcon({ className }: IconProps) {
    return (
        <svg
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
            className={cn('size-[18px] shrink-0', className)}
        >
            <path
                d="M5 2.8h8.5a1.5 1.5 0 0 1 1.5 1.5v11.2a1.8 1.8 0 0 1-1.8 1.8H4.8A1.8 1.8 0 0 1 3 15.5V14h2V4.3A1.5 1.5 0 0 1 6.5 2.8"
                fill="#F8FAFC"
                stroke="#1E293B"
                strokeWidth="1.25"
                strokeLinejoin="round"
            />
            <path
                d="M3 14h8.5v1.5a1.8 1.8 0 0 0 1.7 1.8H4.8A1.8 1.8 0 0 1 3 15.5V14Z"
                fill="#E2E8F0"
                stroke="#1E293B"
                strokeWidth="1.2"
                strokeLinejoin="round"
            />
            <path
                d="M7.3 6.2h5.2M7.3 8.8h5.2M7.3 11.4h3.6"
                stroke="#64748B"
                strokeWidth="1.2"
                strokeLinecap="round"
            />
        </svg>
    );
}

export function PaymentReminderSidebarIcon({ className }: IconProps) {
    return (
        <svg
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
            className={cn('size-[18px] shrink-0', className)}
        >
            <rect
                x="2.5"
                y="6"
                width="15"
                height="11"
                rx="1.5"
                fill="#F8FAFC"
                stroke="#334155"
                strokeWidth="1.2"
            />
            <path
                d="M3 6.8 10 12l7-5.2"
                stroke="#475569"
                strokeWidth="1.2"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
            <path
                d="M10 9.4c-1.8-1.5-3.4-2.8-3.4-4.3 0-1.1.9-2 2-2 .6 0 1.1.3 1.4.8.3-.5.8-.8 1.4-.8 1.1 0 2 .9 2 2 0 1.5-1.6 2.8-3.4 4.3Z"
                fill="#EF4444"
                stroke="#B91C1C"
                strokeWidth="0.8"
            />
        </svg>
    );
}

export function GeoMappingSidebarIcon({ className }: IconProps) {
    return (
        <svg
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
            className={cn('size-[18px] shrink-0', className)}
        >
            <path
                d="M2.2 6.2c1.1-.8 2.8-.6 3.8.3.8.8.4 2.1-.4 2.9-.7.7-.8 1.8-.3 2.7.5.9-.3 2.1-1.2 2-.9-.1-1.5-1.2-1.5-2.3 0-1.2-.9-2-1-3.3 0-.9.1-1.8.6-2.3Z"
                fill="#475569"
            />
            <path
                d="M9.2 5.2c1.8-.7 4.7-.4 6.7.7 1.3.7 2.1 2.1 1.5 3.3-.6 1.1-2 .9-2.8 1.8-.8.9-.6 2.6-1.8 3.1-1.1.5-2.1-.7-2.2-1.9-.1-1.1-.9-1.7-1.7-2.4-.9-.8-.9-2.2-.4-3.2.2-.6.4-1.1.7-1.4Z"
                fill="#475569"
            />
            <circle cx="15.2" cy="14.5" r="1.1" fill="#475569" />
        </svg>
    );
}

export function FtthDesignerSidebarIcon({ className }: IconProps) {
    return (
        <svg
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
            className={cn('size-[18px] shrink-0', className)}
        >
            <rect
                x="6"
                y="5"
                width="8"
                height="10"
                fill="#38BDF8"
                stroke="#1E293B"
                strokeWidth="1.15"
            />
            <path
                d="M6 7.5h8M6 10h8M6 12.5h8"
                stroke="#0284C7"
                strokeWidth="1"
            />
            <ellipse
                cx="10"
                cy="4.5"
                rx="5"
                ry="1.8"
                fill="#E2C6A0"
                stroke="#334155"
                strokeWidth="1.15"
            />
            <ellipse
                cx="10"
                cy="15.2"
                rx="5"
                ry="1.8"
                fill="#E2C6A0"
                stroke="#334155"
                strokeWidth="1.15"
            />
            <path
                d="M6 13.5c-1.8.8-2.4 2.4-3.8 2.6"
                stroke="#0284C7"
                strokeWidth="1.3"
                strokeLinecap="round"
            />
        </svg>
    );
}

export function TransactionsSidebarIcon({ className }: IconProps) {
    return (
        <svg
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
            className={cn('size-[18px] shrink-0', className)}
        >
            <rect
                x="2.2"
                y="4.5"
                width="15.6"
                height="11"
                rx="1.6"
                fill="#EAB308"
                stroke="#1E293B"
                strokeWidth="1.3"
            />
            <rect x="2.5" y="7" width="15" height="2.4" fill="#1E293B" />
            <rect
                x="4.8"
                y="11.6"
                width="4.2"
                height="1.6"
                rx="0.5"
                fill="#FEF08A"
            />
        </svg>
    );
}

export function AccountingSidebarIcon({ className }: IconProps) {
    return (
        <svg
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
            className={cn('size-[18px] shrink-0', className)}
        >
            <rect
                x="2.5"
                y="3"
                width="15"
                height="14"
                rx="1.5"
                fill="#F8FAFC"
                stroke="#334155"
                strokeWidth="1.2"
            />
            <rect
                x="5"
                y="9.5"
                width="2.3"
                height="5.5"
                rx="0.4"
                fill="#22C55E"
            />
            <rect
                x="8.8"
                y="6.2"
                width="2.3"
                height="8.8"
                rx="0.4"
                fill="#EF4444"
            />
            <rect
                x="12.6"
                y="7.8"
                width="2.3"
                height="7.2"
                rx="0.4"
                fill="#3B82F6"
            />
        </svg>
    );
}

export function InventorySidebarIcon({ className }: IconProps) {
    return (
        <svg
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
            className={cn('size-[18px] shrink-0', className)}
        >
            <path
                d="M10 2.4 16.8 5.8v8.4L10 17.6 3.2 14.2V5.8L10 2.4Z"
                fill="#D99B66"
                stroke="#1E293B"
                strokeWidth="1.25"
                strokeLinejoin="round"
            />
            <path
                d="M3.2 5.8 10 9.2l6.8-3.4M10 9.2v8.4"
                stroke="#1E293B"
                strokeWidth="1.2"
                strokeLinejoin="round"
            />
            <path
                d="M6.6 4.1 13.4 7.5v2.6"
                stroke="#FDE68A"
                strokeWidth="1.3"
                strokeLinecap="round"
            />
        </svg>
    );
}

export function RequestsSidebarIcon({ className }: IconProps) {
    return (
        <svg
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
            className={cn('size-[18px] shrink-0', className)}
        >
            <rect
                x="2.5"
                y="6.5"
                width="15"
                height="10.5"
                rx="1.5"
                fill="#F8FAFC"
                stroke="#334155"
                strokeWidth="1.2"
            />
            <path
                d="M3 7.3 10 12.2l7-4.9"
                stroke="#475569"
                strokeWidth="1.2"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
            <path
                d="M10 2.5v4.8m0 0-2-1.8m2 1.8 2-1.8"
                stroke="#0284C7"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        </svg>
    );
}

export function SupportTicketsSidebarIcon({ className }: IconProps) {
    return (
        <svg
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
            className={cn('size-[18px] shrink-0', className)}
        >
            <path
                d="M2.5 6.2c0-.7.5-1.2 1.2-1.2h12.6c.7 0 1.2.5 1.2 1.2v2.1a1.7 1.7 0 0 0 0 3.4v2.1c0 .7-.5 1.2-1.2 1.2H3.7c-.7 0-1.2-.5-1.2-1.2v-2.1a1.7 1.7 0 0 0 0-3.4V6.2Z"
                fill="#67E8F9"
                stroke="#1E293B"
                strokeWidth="1.2"
                strokeLinejoin="round"
            />
            <path
                d="M12.8 5.4v9.2"
                stroke="#0E7490"
                strokeWidth="1.1"
                strokeDasharray="1.6 1.6"
            />
            <path
                d="M5.6 8.6h4.6M5.6 11.4h4.6"
                stroke="#0E7490"
                strokeWidth="1.2"
                strokeLinecap="round"
            />
        </svg>
    );
}

export function InstallationTrackerSidebarIcon({ className }: IconProps) {
    return (
        <svg
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
            className={cn('size-[18px] shrink-0', className)}
        >
            <rect
                x="2.5"
                y="13.2"
                width="15"
                height="4"
                rx="0.8"
                fill="#0F172A"
            />
            <path
                d="M6.2 13.2V3.5M8.8 13.2V5.5M4 5.5h12.5M6.2 3.5l9.5 2M6.2 3.5l-2.2 2"
                stroke="#334155"
                strokeWidth="1.2"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
            <path
                d="M14.2 5.5v4.2"
                stroke="#0284C7"
                strokeWidth="1.2"
                strokeLinecap="round"
            />
            <rect
                x="12.8"
                y="9.7"
                width="2.8"
                height="2"
                rx="0.4"
                fill="#F59E0B"
            />
        </svg>
    );
}

export function ToolboxSidebarIcon({ className }: IconProps) {
    return (
        <svg
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
            className={cn('size-[18px] shrink-0', className)}
        >
            <path
                d="M7.2 5.8V4.4c0-.6.5-1.1 1.1-1.1h3.4c.6 0 1.1.5 1.1 1.1v1.4"
                stroke="#334155"
                strokeWidth="1.4"
                strokeLinecap="round"
            />
            <rect
                x="2.5"
                y="5.8"
                width="15"
                height="10.5"
                rx="1.8"
                fill="#EF4444"
                stroke="#1E293B"
                strokeWidth="1.25"
            />
            <path d="M2.8 10.2h14.4" stroke="#1E293B" strokeWidth="1.1" />
            <rect
                x="6.2"
                y="9.1"
                width="2"
                height="2.4"
                rx="0.4"
                fill="#F8FAFC"
            />
            <rect
                x="11.8"
                y="9.1"
                width="2"
                height="2.4"
                rx="0.4"
                fill="#F8FAFC"
            />
        </svg>
    );
}

export function NetworkAdvisorySidebarIcon({ className }: IconProps) {
    return (
        <svg
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
            className={cn('size-[18px] shrink-0', className)}
        >
            <path
                d="M8 7.6 15.8 4.4v9.6L8 10.8V7.6Z"
                fill="#F8FAFC"
                stroke="#0F172A"
                strokeWidth="1.25"
                strokeLinejoin="round"
            />
            <rect
                x="3.2"
                y="7.4"
                width="4.8"
                height="3.6"
                rx="1"
                fill="#EF4444"
                stroke="#0F172A"
                strokeWidth="1.2"
            />
            <path
                d="M5.2 11l1.2 3.8h1.8L7.2 11"
                fill="#CBD5E1"
                stroke="#0F172A"
                strokeWidth="1.1"
                strokeLinejoin="round"
            />
        </svg>
    );
}

export function SmsGatewaySidebarIcon({ className }: IconProps) {
    return (
        <svg
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
            className={cn('size-[18px] shrink-0', className)}
        >
            <rect
                x="5.5"
                y="2.4"
                width="9"
                height="15.2"
                rx="1.6"
                fill="#475569"
                stroke="#1E293B"
                strokeWidth="1.2"
            />
            <rect
                x="7"
                y="4.5"
                width="6"
                height="9.8"
                rx="0.6"
                fill="#38BDF8"
            />
            <circle cx="10" cy="16" r="0.7" fill="#F8FAFC" />
        </svg>
    );
}

export function SystemLogsSidebarIcon({ className }: IconProps) {
    return (
        <svg
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
            className={cn('size-[18px] shrink-0', className)}
        >
            <rect
                x="3.5"
                y="3.8"
                width="13"
                height="13.7"
                rx="1.5"
                fill="#D6B38C"
                stroke="#334155"
                strokeWidth="1.2"
            />
            <rect
                x="5.2"
                y="5.6"
                width="9.6"
                height="10.2"
                rx="0.6"
                fill="#F8FAFC"
            />
            <rect
                x="7.2"
                y="2.4"
                width="5.6"
                height="2.6"
                rx="0.8"
                fill="#94A3B8"
                stroke="#334155"
                strokeWidth="1.1"
            />
            <path
                d="M6.8 8.2h6.4M6.8 10.6h6.4M6.8 13h4.4"
                stroke="#64748B"
                strokeWidth="1.1"
                strokeLinecap="round"
            />
        </svg>
    );
}

export function UserManagementSidebarIcon({ className }: IconProps) {
    return (
        <svg
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
            className={cn('size-[18px] shrink-0', className)}
        >
            <circle
                cx="10"
                cy="6.8"
                r="3.2"
                fill="#94A3B8"
                stroke="#1E293B"
                strokeWidth="1.2"
            />
            <path
                d="M4.2 16.4c0-2.7 2.6-4.4 5.8-4.4s5.8 1.7 5.8 4.4v.8H4.2v-.8Z"
                fill="#94A3B8"
                stroke="#1E293B"
                strokeWidth="1.2"
                strokeLinejoin="round"
            />
        </svg>
    );
}

export function RolesPermissionsSidebarIcon({ className }: IconProps) {
    return (
        <svg
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
            className={cn('size-[18px] shrink-0', className)}
        >
            <path
                d="M5.8 8.5V6.2a3.2 3.2 0 0 1 6.4 0v2.3"
                stroke="#334155"
                strokeWidth="1.5"
                strokeLinecap="round"
            />
            <rect
                x="3.6"
                y="8.5"
                width="10.8"
                height="8.5"
                rx="1.6"
                fill="#FACC15"
                stroke="#1E293B"
                strokeWidth="1.2"
            />
            <circle
                cx="14.6"
                cy="8.2"
                r="2.2"
                fill="#FDE047"
                stroke="#1E293B"
                strokeWidth="1.1"
            />
            <path
                d="M14.6 10.4v4.6m0-1.6h1.6"
                stroke="#CA8A04"
                strokeWidth="1.3"
                strokeLinecap="round"
            />
        </svg>
    );
}

export function PaymentGatewaysSidebarIcon({ className }: IconProps) {
    return (
        <svg
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
            className={cn('size-[18px] shrink-0', className)}
        >
            <path
                d="M7.6 3.2h4.8l-1 2.4H8.6l-1-2.4Z"
                fill="#FACC15"
                stroke="#1E293B"
                strokeWidth="1.1"
                strokeLinejoin="round"
            />
            <path
                d="M10 5.6c3.5 0 5.6 3.1 5.6 6.5 0 2.9-2.2 5-5.6 5s-5.6-2.1-5.6-5c0-3.4 2.1-6.5 5.6-6.5Z"
                fill="#FACC15"
                stroke="#1E293B"
                strokeWidth="1.2"
            />
            <path
                d="M10 8.6v5.4M11.3 9.7c0-.6-.6-1-1.3-1-.8 0-1.3.4-1.3 1s.5.8 1.3 1c.8.2 1.3.5 1.3 1.1 0 .6-.5 1.1-1.3 1.1-.8 0-1.3-.4-1.3-1"
                stroke="#16A34A"
                strokeWidth="1.2"
                strokeLinecap="round"
            />
        </svg>
    );
}

export function SettingsSidebarIcon({ className }: IconProps) {
    return (
        <svg
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
            className={cn('size-[18px] shrink-0', className)}
        >
            <path
                d="M10 3.2 11.2 4.6l1.8-.3.6 1.7 1.7.7-.3 1.8L16.4 10l-1.4 1.2.3 1.8-1.7.6-.7 1.7-1.8-.3L10 16.8l-1.2-1.4-1.8.3-.6-1.7-1.7-.7.3-1.8L3.6 10 5 8.8 4.7 7l1.7-.6.7-1.7 1.8.3L10 3.2Z"
                fill="#EFF6FF"
                stroke="#2563EB"
                strokeWidth="1.2"
                strokeLinejoin="round"
            />
            <circle
                cx="10"
                cy="10"
                r="2.3"
                fill="#FFFFFF"
                stroke="#EA580C"
                strokeWidth="1.2"
            />
        </svg>
    );
}

export function SubmenuCaretIcon({ className }: IconProps) {
    return (
        <svg
            viewBox="0 0 12 12"
            fill="none"
            aria-hidden="true"
            className={cn(
                'size-2.5 shrink-0 text-slate-500 dark:text-slate-400',
                className,
            )}
        >
            <path d="M4.2 3L8 6L4.2 9V3Z" fill="currentColor" />
        </svg>
    );
}
