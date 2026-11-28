import { Link, usePage } from '@inertiajs/react';
import AppLogo from '@/components/app-logo';
import { NavMain } from '@/components/nav-main';
import { NavUser } from '@/components/nav-user';
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarHeader,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
    SidebarRail,
} from '@/components/ui/sidebar';
import {
    filterVisibleSidebarGroups,
    ispSidebarNavGroups,
} from '@/lib/sidebar-navigation';
import { dashboard } from '@/routes';

export function AppSidebar() {
    const { systemSettings } = usePage().props;
    const visibleGroups = filterVisibleSidebarGroups(
        ispSidebarNavGroups,
        systemSettings?.navigation,
    );

    return (
        <Sidebar
            collapsible="icon"
            variant="sidebar"
            className="border-slate-200/80 bg-white dark:border-sidebar-border dark:bg-sidebar"
        >
            <SidebarHeader className="border-b border-slate-100 px-3 py-2.5 dark:border-sidebar-border">
                <SidebarMenu>
                    <SidebarMenuItem>
                        <SidebarMenuButton size="lg" asChild>
                            <Link href={dashboard()} prefetch>
                                <AppLogo />
                            </Link>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                </SidebarMenu>
            </SidebarHeader>

            <SidebarContent className="gap-0 bg-white dark:bg-sidebar">
                <NavMain groups={visibleGroups} />
            </SidebarContent>

            <SidebarFooter className="border-t border-slate-100 bg-white dark:border-sidebar-border dark:bg-sidebar">
                <NavUser />
            </SidebarFooter>

            <SidebarRail />
        </Sidebar>
    );
}
