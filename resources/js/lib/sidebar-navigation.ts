import {
    AccountingSidebarIcon,
    BillingSidebarIcon,
    DashboardSidebarIcon,
    FtthDesignerSidebarIcon,
    GeoMappingSidebarIcon,
    InstallationTrackerSidebarIcon,
    InternetPlansSidebarIcon,
    InventorySidebarIcon,
    NetworkAdvisorySidebarIcon,
    PaymentGatewaysSidebarIcon,
    PaymentReminderSidebarIcon,
    RequestsSidebarIcon,
    SettingsSidebarIcon,
    SubscribersSidebarIcon,
    SupportTicketsSidebarIcon,
    SystemLogsSidebarIcon,
    ToolboxSidebarIcon,
    TransactionsSidebarIcon,
} from '@/components/sidebar-icons';
import { dashboard } from '@/routes';
import { index as accountingIndex } from '@/routes/accounting';
import { index as billingIndex } from '@/routes/billing';
import { index as ftthDesignerIndex } from '@/routes/ftth-designer';
import { index as geoMappingIndex } from '@/routes/geo-mapping';
import { index as installationTrackerIndex } from '@/routes/installation-tracker';
import { index as internetPlansIndex } from '@/routes/internet-plans';
import { index as inventoryIndex } from '@/routes/inventory';
import { index as jobOrdersIndex } from '@/routes/job-orders';
import { index as networkAdvisoryIndex } from '@/routes/network-advisory';
import { index as paymentGatewaysIndex } from '@/routes/payment-gateways';
import { index as paymentReminderIndex } from '@/routes/payment-reminder';
import { index as requestsIndex } from '@/routes/requests';
import { edit as settingsEdit } from '@/routes/settings';
import { index as subscribersIndex } from '@/routes/subscribers';
import { index as supportTicketsIndex } from '@/routes/support-tickets';
import { index as systemLogsIndex } from '@/routes/system-logs';
import {
    bandwidthCalculator,
    ipCalculator,
    ponCalculator,
} from '@/routes/tools';
import { index as transactionsIndex } from '@/routes/transactions';
import type { SharedNavigationSettings } from '@/types/global';
import type { SidebarNavGroup, SidebarNavItem } from '@/types/navigation';

export const ispSidebarNavGroups: SidebarNavGroup[] = [
    {
        key: 'overview',
        label: 'Overview',
        items: [
            {
                key: 'dashboard',
                title: 'Dashboard',
                href: dashboard(),
                icon: DashboardSidebarIcon,
            },
        ],
    },
    {
        key: 'subscribers-plans',
        label: 'Subscribers & Plans',
        items: [
            {
                key: 'subscribers',
                title: 'Subscribers',
                href: subscribersIndex(),
                icon: SubscribersSidebarIcon,
                visibilityKey: 'show_subscribers',
            },
            {
                key: 'internet-plans',
                title: 'Internet Plans',
                href: internetPlansIndex(),
                icon: InternetPlansSidebarIcon,
                visibilityKey: 'show_internet_plans',
            },
            {
                key: 'requests',
                title: 'Requests',
                href: requestsIndex(),
                icon: RequestsSidebarIcon,
                visibilityKey: 'show_requests',
            },
        ],
    },
    {
        key: 'billing-finance',
        label: 'Billing & Finance',
        items: [
            {
                key: 'billing',
                title: 'Billing',
                href: billingIndex(),
                icon: BillingSidebarIcon,
                visibilityKey: 'show_billing',
            },
            {
                key: 'transactions',
                title: 'Transactions',
                href: transactionsIndex(),
                icon: TransactionsSidebarIcon,
            },
            {
                key: 'payment-reminder',
                title: 'Payment Reminder',
                href: paymentReminderIndex(),
                icon: PaymentReminderSidebarIcon,
            },
            {
                key: 'payment-gateways',
                title: 'Payment Gateways',
                href: paymentGatewaysIndex(),
                icon: PaymentGatewaysSidebarIcon,
            },
            {
                key: 'accounting',
                title: 'Accounting',
                href: accountingIndex(),
                icon: AccountingSidebarIcon,
                visibilityKey: 'show_reports',
            },
        ],
    },
    {
        key: 'operations-network',
        label: 'Operations & Network',
        items: [
            {
                key: 'operations-support',
                title: 'Operations & Support',
                icon: SupportTicketsSidebarIcon,
                items: [
                    {
                        title: 'Support Tickets',
                        href: supportTicketsIndex(),
                        icon: SupportTicketsSidebarIcon,
                    },
                    {
                        title: 'Installation Tracker',
                        href: installationTrackerIndex(),
                        icon: InstallationTrackerSidebarIcon,
                        visibilityKey: 'show_installation_tracker',
                    },
                    {
                        title: 'Job Orders',
                        href: jobOrdersIndex(),
                        icon: ToolboxSidebarIcon,
                    },
                    {
                        title: 'Inventory',
                        href: inventoryIndex(),
                        icon: InventorySidebarIcon,
                    },
                ],
            },
            {
                key: 'network-engineering',
                title: 'Network & Engineering',
                icon: GeoMappingSidebarIcon,
                items: [
                    {
                        title: 'Geo Mapping',
                        href: geoMappingIndex(),
                        icon: GeoMappingSidebarIcon,
                        visibilityKey: 'show_geo_mapping',
                    },
                    {
                        title: 'FTTH Designer',
                        href: ftthDesignerIndex(),
                        icon: FtthDesignerSidebarIcon,
                    },
                    {
                        title: 'Network Advisory',
                        href: networkAdvisoryIndex(),
                        icon: NetworkAdvisorySidebarIcon,
                    },
                ],
            },
            {
                key: 'tools',
                title: 'Tools',
                icon: ToolboxSidebarIcon,
                items: [
                    {
                        title: 'IP Subnet Calculator',
                        href: ipCalculator(),
                    },
                    {
                        title: 'PON Optical Calculator',
                        href: ponCalculator(),
                    },
                    {
                        title: 'Rate-Limit Calculator',
                        href: bandwidthCalculator(),
                    },
                ],
            },
        ],
    },
    {
        key: 'administration',
        label: 'Administration',
        items: [
            {
                key: 'system-logs',
                title: 'System Logs',
                href: systemLogsIndex(),
                icon: SystemLogsSidebarIcon,
            },
            {
                key: 'settings',
                title: 'Settings',
                href: settingsEdit(),
                icon: SettingsSidebarIcon,
            },
        ],
    },
];

export const ispSidebarNavItems: SidebarNavItem[] = ispSidebarNavGroups.flatMap(
    (group) => group.items,
);

export function filterVisibleSidebarItems(
    items: SidebarNavItem[],
    navigation?: SharedNavigationSettings,
): SidebarNavItem[] {
    if (!navigation) {
        return items;
    }

    return items
        .filter((item) => {
            if (!item.visibilityKey) {
                return true;
            }

            return navigation[item.visibilityKey] !== false;
        })
        .map((item) => {
            if (!item.items) {
                return item;
            }

            return {
                ...item,
                items: item.items.filter(
                    (sub) =>
                        !sub.visibilityKey ||
                        navigation[sub.visibilityKey] !== false,
                ),
            };
        })
        .filter((item) => !item.items || item.items.length > 0);
}

export function filterVisibleSidebarGroups(
    groups: SidebarNavGroup[],
    navigation?: SharedNavigationSettings,
): SidebarNavGroup[] {
    return groups
        .map((group) => ({
            ...group,
            items: filterVisibleSidebarItems(group.items, navigation),
        }))
        .filter((group) => group.items.length > 0);
}
