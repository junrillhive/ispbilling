import type { Auth } from '@/types/auth';

export type SharedNavigationSettings = {
    default_landing_page?: string;
    sidebar_default_state?: 'expanded' | 'collapsed';
    enable_quick_search?: boolean;
    show_subscribers?: boolean;
    show_billing?: boolean;
    show_internet_plans?: boolean;
    show_geo_mapping?: boolean;
    show_installation_tracker?: boolean;
    show_requests?: boolean;
    show_reports?: boolean;
    [key: string]: unknown;
};

export type SharedSystemSettings = {
    companyName: string;
    companyLogoUrl: string | null;
    themeColor: string;
    navigation: SharedNavigationSettings;
};

declare module 'react' {
    interface InputHTMLAttributes<T> {
        passwordrules?: string;
    }
}

declare module '@inertiajs/core' {
    export interface InertiaConfig {
        sharedPageProps: {
            name: string;
            auth: Auth;
            sidebarOpen: boolean;
            systemSettings?: SharedSystemSettings;
            [key: string]: unknown;
        };
    }
}
