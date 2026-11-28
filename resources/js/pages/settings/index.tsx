import { Head, Link, usePage } from '@inertiajs/react';
import Heading from '@/components/heading';
import {
    RolesPermissionsTabForm,
    SmsGatewayTabForm,
    UserManagementTabForm,
} from '@/components/settings/admin-sms-tabs';
import { GeneralTabForm } from '@/components/settings/general-tab-form';
import { MikrotikTabPanel } from '@/components/settings/mikrotik-tab-panel';
import {
    BillingTabForm,
    EmailTabForm,
    NavigationTabForm,
} from '@/components/settings/navigation-email-billing-tabs';
import {
    GeoMappingTabForm,
    InstallationTrackerTabForm,
    InternetPlansTabForm,
    RequestsTabForm,
    SecurityPrivacyTabForm,
    SubscribersTabForm,
} from '@/components/settings/operations-security-tabs';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';
import { edit as editSettings } from '@/routes/settings';
import type {
    MikrotikProtocolOption,
    MikrotikRouterItem,
    SettingsTabOption,
    SettingsTabSlug,
    SystemSettingsMap,
    ThemeColorOption,
} from '@/types/settings';

type SystemSettingsPageProps = {
    activeTab: SettingsTabSlug;
    tabs: SettingsTabOption[];
    themeColors: ThemeColorOption[];
    mikrotikProtocols: MikrotikProtocolOption[];
    routers: MikrotikRouterItem[];
    selectedRouterId: number | null;
    settings: SystemSettingsMap;
};

export default function SystemSettings({
    activeTab,
    tabs,
    themeColors,
    mikrotikProtocols,
    routers,
    selectedRouterId,
    settings,
}: SystemSettingsPageProps) {
    const { systemSettings } = usePage().props;
    const activeTabMeta = tabs.find((tab) => tab.slug === activeTab);
    const pageTitle =
        activeTab === 'general' || !activeTabMeta
            ? 'Settings'
            : `${activeTabMeta.label} - Settings`;

    const formResetKey = `${activeTab}-${selectedRouterId ?? 'all'}-${JSON.stringify(settings[activeTab])}`;

    return (
        <>
            <Head title={pageTitle} />

            <div className="px-4 py-6">
                <Heading
                    title="Settings"
                    description="Manage your ISP branding, MikroTik routers, billing rules, and system preferences"
                />

                <div className="flex flex-col lg:flex-row lg:space-x-12">
                    <aside className="w-full max-w-xl shrink-0 lg:w-52">
                        <nav
                            className="flex flex-col space-y-1 space-x-0"
                            aria-label="Settings sections"
                        >
                            {tabs.map((tab) => {
                                const isActive = tab.slug === activeTab;
                                const href =
                                    tab.slug === 'general'
                                        ? editSettings()
                                        : editSettings(tab.slug);

                                return (
                                    <Button
                                        key={tab.slug}
                                        size="sm"
                                        variant="ghost"
                                        asChild
                                        className={cn('w-full justify-start', {
                                            'bg-muted font-medium': isActive,
                                        })}
                                    >
                                        <Link
                                            href={href}
                                            prefetch
                                            preserveScroll
                                            aria-current={
                                                isActive ? 'page' : undefined
                                            }
                                            data-test={`settings-tab-${tab.slug}`}
                                        >
                                            {tab.label}
                                        </Link>
                                    </Button>
                                );
                            })}
                        </nav>
                    </aside>

                    <Separator className="my-6 lg:hidden" />

                    <div className="max-w-4xl min-w-0 flex-1">
                        <section key={formResetKey} className="space-y-8">
                            {activeTab === 'general' && (
                                <GeneralTabForm
                                    initialValues={settings.general}
                                    themeColors={themeColors}
                                    routers={routers}
                                    selectedRouterId={selectedRouterId}
                                    savedThemeColor={
                                        (systemSettings?.themeColor as
                                            | SystemSettingsMap['general']['theme_color']
                                            | undefined) ??
                                        settings.general.theme_color
                                    }
                                />
                            )}

                            {activeTab === 'mikrotik-config' && (
                                <MikrotikTabPanel
                                    routers={routers}
                                    protocols={mikrotikProtocols}
                                    initialSettings={
                                        settings['mikrotik-config']
                                    }
                                />
                            )}

                            {activeTab === 'navigation' && (
                                <NavigationTabForm
                                    initialValues={settings.navigation}
                                />
                            )}

                            {activeTab === 'email' && (
                                <EmailTabForm initialValues={settings.email} />
                            )}

                            {activeTab === 'sms-gateway' && (
                                <SmsGatewayTabForm
                                    initialValues={settings['sms-gateway']}
                                />
                            )}

                            {activeTab === 'billing' && (
                                <BillingTabForm
                                    initialValues={settings.billing}
                                    routers={routers}
                                />
                            )}

                            {activeTab === 'geo-mapping' && (
                                <GeoMappingTabForm
                                    initialValues={settings['geo-mapping']}
                                />
                            )}

                            {activeTab === 'subscribers' && (
                                <SubscribersTabForm
                                    initialValues={settings.subscribers}
                                />
                            )}

                            {activeTab === 'internet-plans' && (
                                <InternetPlansTabForm
                                    initialValues={settings['internet-plans']}
                                />
                            )}

                            {activeTab === 'installation-tracker' && (
                                <InstallationTrackerTabForm
                                    initialValues={
                                        settings['installation-tracker']
                                    }
                                />
                            )}

                            {activeTab === 'requests' && (
                                <RequestsTabForm
                                    initialValues={settings.requests}
                                />
                            )}

                            {activeTab === 'user-management' && (
                                <UserManagementTabForm
                                    initialValues={settings['user-management']}
                                />
                            )}

                            {activeTab === 'roles-permissions' && (
                                <RolesPermissionsTabForm
                                    initialValues={
                                        settings['roles-permissions']
                                    }
                                />
                            )}

                            {activeTab === 'security-privacy' && (
                                <SecurityPrivacyTabForm
                                    initialValues={settings['security-privacy']}
                                />
                            )}
                        </section>
                    </div>
                </div>
            </div>
        </>
    );
}

SystemSettings.layout = {
    breadcrumbs: [
        {
            title: 'Settings',
            href: editSettings(),
        },
    ],
};
