<?php

namespace App\Enums;

enum SubscriberStatus: string
{
    case PendingOnboarding = 'pending_onboarding';
    case Active = 'active';
    case Suspended = 'suspended';
    case Disconnected = 'disconnected';
    case Ignored = 'ignored';

    /**
     * Get the human-readable label for the subscriber status.
     */
    public function label(): string
    {
        return match ($this) {
            self::PendingOnboarding => 'Waiting List',
            self::Active => 'Active',
            self::Suspended => 'Suspended',
            self::Disconnected => 'Disconnected',
            self::Ignored => 'Ignored',
        };
    }

    /**
     * Return all statuses formatted for Inertia frontend controls.
     *
     * @return list<array{value: string, label: string}>
     */
    public static function options(): array
    {
        return array_map(
            static fn (self $status): array => [
                'value' => $status->value,
                'label' => $status->label(),
            ],
            self::cases(),
        );
    }
}
