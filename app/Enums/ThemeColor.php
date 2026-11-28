<?php

namespace App\Enums;

enum ThemeColor: string
{
    case Blue = 'blue';
    case Green = 'green';
    case Purple = 'purple';
    case Red = 'red';
    case Orange = 'orange';
    case Slate = 'slate';

    /**
     * Get the display label for the theme color.
     */
    public function label(): string
    {
        return match ($this) {
            self::Blue => 'Blue',
            self::Green => 'Green',
            self::Purple => 'Purple',
            self::Red => 'Red',
            self::Orange => 'Orange',
            self::Slate => 'Slate',
        };
    }

    /**
     * Get the hex swatch color used in the UI.
     */
    public function hex(): string
    {
        return match ($this) {
            self::Blue => '#2563eb',
            self::Green => '#16a34a',
            self::Purple => '#7c3aed',
            self::Red => '#dc2626',
            self::Orange => '#ea580c',
            self::Slate => '#475569',
        };
    }

    /**
     * Return all theme colors formatted for Inertia props.
     *
     * @return list<array{value: string, label: string, hex: string}>
     */
    public static function options(): array
    {
        return array_map(
            static fn (self $color): array => [
                'value' => $color->value,
                'label' => $color->label(),
                'hex' => $color->hex(),
            ],
            self::cases(),
        );
    }
}
