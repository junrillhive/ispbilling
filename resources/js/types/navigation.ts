import type { InertiaLinkProps } from '@inertiajs/react';
import type { LucideIcon } from 'lucide-react';
import type { ComponentType } from 'react';

export type NavIcon = LucideIcon | ComponentType<{ className?: string }>;

export type BreadcrumbItem = {
    title: string;
    href: NonNullable<InertiaLinkProps['href']>;
};

export type NavItem = {
    title: string;
    href: NonNullable<InertiaLinkProps['href']>;
    icon?: NavIcon | null;
    isActive?: boolean;
};

export type SidebarNavSubItem = {
    title: string;
    href: NonNullable<InertiaLinkProps['href']>;
    icon?: NavIcon;
    visibilityKey?: string;
};

export type SidebarNavItem = {
    key: string;
    title: string;
    href?: NonNullable<InertiaLinkProps['href']>;
    icon: NavIcon;
    visibilityKey?: string;
    items?: SidebarNavSubItem[];
};

export type SidebarNavGroup = {
    key: string;
    label: string;
    items: SidebarNavItem[];
};
