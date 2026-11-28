<?php

namespace App\Enums;

enum SuspensionMode: string
{
    case DisableSecret = 'disable_secret';
    case SwitchProfile = 'switch_profile';

    /**
     * Get the human-readable label for the suspension mode.
     */
    public function label(): string
    {
        return match ($this) {
            self::DisableSecret => 'Disable PPPoE Secret (disabled=yes)',
            self::SwitchProfile => 'Switch to Suspended/Expired PPP Profile',
        };
    }

    /**
     * Return all suspension modes formatted for Inertia frontend controls.
     *
     * @return list<array{value: string, label: string}>
     */
    public static function options(): array
    {
        return array_map(
            static fn (self $mode): array => [
                'value' => $mode->value,
                'label' => $mode->label(),
            ],
            self::cases(),
        );
    }
}
