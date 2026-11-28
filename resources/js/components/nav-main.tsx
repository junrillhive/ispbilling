import { Link } from '@inertiajs/react';
import { SubmenuCaretIcon } from '@/components/sidebar-icons';
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from '@/components/ui/collapsible';
import {
    SidebarGroup,
    SidebarGroupLabel,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
    SidebarMenuSub,
    SidebarMenuSubButton,
    SidebarMenuSubItem,
    useSidebar,
} from '@/components/ui/sidebar';
import { useCurrentUrl } from '@/hooks/use-current-url';
import { cn } from '@/lib/utils';
import type { SidebarNavGroup, SidebarNavItem } from '@/types';

const baseRowClasses =
    'h-9.5 gap-3 rounded-none px-4 text-[13.5px] font-normal transition-colors group-data-[collapsible=icon]:mx-auto group-data-[collapsible=icon]:rounded-md [&>svg]:size-[18px]';

const activeRowClasses =
    'data-[active=true]:border-r-[3px] data-[active=true]:border-[#1d63ed] data-[active=true]:bg-[#edf3ff] data-[active=true]:font-medium data-[active=true]:text-[#1d63ed] group-data-[collapsible=icon]:data-[active=true]:border-r-0 dark:data-[active=true]:border-blue-400 dark:data-[active=true]:bg-blue-950/50 dark:data-[active=true]:text-blue-400';

const inactiveRowClasses =
    'text-[#1e293b] hover:bg-[#f2f6fc] hover:text-[#0f172a] dark:text-slate-200 dark:hover:bg-sidebar-accent dark:hover:text-white';

export function NavMain({ groups }: { groups: SidebarNavGroup[] }) {
    const { isCurrentUrl, isCurrentOrParentUrl } = useCurrentUrl();
    const { state, isMobile, setOpen } = useSidebar();

    const checkItemActive = (item: SidebarNavItem): boolean => {
        if (item.items && item.items.length > 0) {
            return item.items.some((sub) => isCurrentOrParentUrl(sub.href));
        }

        if (!item.href) {
            return false;
        }

        if (item.key === 'dashboard') {
            return isCurrentUrl(item.href);
        }

        return isCurrentOrParentUrl(item.href);
    };

    return (
        <div className="flex flex-col py-1">
            {groups.map((group) => (
                <SidebarGroup
                    key={group.key}
                    className="px-0 py-1.5 group-data-[collapsible=icon]:py-0.5"
                >
                    <SidebarGroupLabel className="h-6 px-4 text-[11px] font-semibold tracking-wider text-slate-400 uppercase dark:text-slate-500">
                        {group.label}
                    </SidebarGroupLabel>
                    <SidebarMenu className="gap-0.5">
                        {group.items.map((item) => {
                            const Icon = item.icon;
                            const isActive = checkItemActive(item);

                            if (item.items && item.items.length > 0) {
                                return (
                                    <Collapsible
                                        key={item.key}
                                        asChild
                                        defaultOpen={isActive}
                                        className="group/collapsible"
                                    >
                                        <SidebarMenuItem>
                                            <CollapsibleTrigger asChild>
                                                <SidebarMenuButton
                                                    isActive={isActive}
                                                    tooltip={{
                                                        children: item.title,
                                                    }}
                                                    onClick={() => {
                                                        if (
                                                            state ===
                                                                'collapsed' &&
                                                            !isMobile
                                                        ) {
                                                            setOpen(true);
                                                        }
                                                    }}
                                                    className={cn(
                                                        baseRowClasses,
                                                        inactiveRowClasses,
                                                        activeRowClasses,
                                                    )}
                                                >
                                                    <Icon />
                                                    <span>{item.title}</span>
                                                    <SubmenuCaretIcon className="ml-auto transition-transform duration-200 group-data-[collapsible=icon]:hidden group-data-[state=open]/collapsible:rotate-90" />
                                                </SidebarMenuButton>
                                            </CollapsibleTrigger>
                                            <CollapsibleContent>
                                                <SidebarMenuSub className="mx-5 my-1 border-slate-200 dark:border-sidebar-border">
                                                    {item.items.map(
                                                        (subItem) => {
                                                            const isSubActive =
                                                                isCurrentOrParentUrl(
                                                                    subItem.href,
                                                                );
                                                            const SubIcon =
                                                                subItem.icon;

                                                            return (
                                                                <SidebarMenuSubItem
                                                                    key={
                                                                        subItem.title
                                                                    }
                                                                >
                                                                    <SidebarMenuSubButton
                                                                        asChild
                                                                        isActive={
                                                                            isSubActive
                                                                        }
                                                                        className={cn(
                                                                            'h-8 text-[13px]',
                                                                            isSubActive &&
                                                                                'bg-[#edf3ff] font-medium text-[#1d63ed] dark:bg-blue-950/50 dark:text-blue-400',
                                                                        )}
                                                                    >
                                                                        <Link
                                                                            href={
                                                                                subItem.href
                                                                            }
                                                                            prefetch
                                                                        >
                                                                            {SubIcon && (
                                                                                <SubIcon className="size-4" />
                                                                            )}
                                                                            <span>
                                                                                {
                                                                                    subItem.title
                                                                                }
                                                                            </span>
                                                                        </Link>
                                                                    </SidebarMenuSubButton>
                                                                </SidebarMenuSubItem>
                                                            );
                                                        },
                                                    )}
                                                </SidebarMenuSub>
                                            </CollapsibleContent>
                                        </SidebarMenuItem>
                                    </Collapsible>
                                );
                            }

                            if (!item.href) {
                                return null;
                            }

                            return (
                                <SidebarMenuItem key={item.key}>
                                    <SidebarMenuButton
                                        asChild
                                        isActive={isActive}
                                        tooltip={{ children: item.title }}
                                        className={cn(
                                            baseRowClasses,
                                            inactiveRowClasses,
                                            activeRowClasses,
                                        )}
                                    >
                                        <Link href={item.href} prefetch>
                                            <Icon />
                                            <span>{item.title}</span>
                                        </Link>
                                    </SidebarMenuButton>
                                </SidebarMenuItem>
                            );
                        })}
                    </SidebarMenu>
                </SidebarGroup>
            ))}
        </div>
    );
}
