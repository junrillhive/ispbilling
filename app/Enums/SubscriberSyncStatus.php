<?php

namespace App\Enums;

enum SubscriberSyncStatus: string
{
    case Synced = 'synced';
    case Pending = 'pending';
    case Failed = 'failed';
    case NotSynced = 'not_synced';

    /**
     * Get the human-readable label for the sync status.
     */
    public function label(): string
    {
        return match ($this) {
            self::Synced => 'Synced',
            self::Pending => 'Pending Sync',
            self::Failed => 'Sync Error',
            self::NotSynced => 'Not Synced',
        };
    }

    /**
     * Return all sync statuses formatted for Inertia frontend controls.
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
