<?php

namespace App\Enums;

enum SettingsTab: string
{
    case General = 'general';
    case MikrotikConfig = 'mikrotik-config';
    case Navigation = 'navigation';
    case Email = 'email';
    case SmsGateway = 'sms-gateway';
    case Billing = 'billing';
    case GeoMapping = 'geo-mapping';
    case Subscribers = 'subscribers';
    case InternetPlans = 'internet-plans';
    case InstallationTracker = 'installation-tracker';
    case Requests = 'requests';
    case UserManagement = 'user-management';
    case RolesPermissions = 'roles-permissions';
    case SecurityPrivacy = 'security-privacy';

    /**
     * Get the human-readable label for the settings tab.
     */
    public function label(): string
    {
        return match ($this) {
            self::General => 'General',
            self::MikrotikConfig => 'MikroTik Config',
            self::Navigation => 'Navigation',
            self::Email => 'Email',
            self::SmsGateway => 'SMS Gateway',
            self::Billing => 'Billing',
            self::GeoMapping => 'Geo Mapping',
            self::Subscribers => 'Subscribers',
            self::InternetPlans => 'Internet Plans',
            self::InstallationTracker => 'Installation Tracker',
            self::Requests => 'Requests',
            self::UserManagement => 'User Management',
            self::RolesPermissions => 'Roles & Permissions',
            self::SecurityPrivacy => 'Security & Privacy',
        };
    }

    /**
     * Return all tabs formatted for Inertia props.
     *
     * @return list<array{slug: string, label: string}>
     */
    public static function options(): array
    {
        return array_map(
            static fn (self $tab): array => [
                'slug' => $tab->value,
                'label' => $tab->label(),
            ],
            self::cases(),
        );
    }
}
