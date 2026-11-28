<?php

namespace App\Enums;

enum InternetPlanCategory: string
{
    case Residential = 'residential';
    case Business = 'business';
    case Promo = 'promo';
    case Complimentary = 'complimentary';

    /**
     * Get the human-readable label for the plan category.
     */
    public function label(): string
    {
        return match ($this) {
            self::Residential => 'Residential',
            self::Business => 'Business',
            self::Promo => 'Promo',
            self::Complimentary => 'Internal / Complimentary',
        };
    }

    /**
     * Return all categories formatted for Inertia frontend controls.
     *
     * @return list<array{value: string, label: string}>
     */
    public static function options(): array
    {
        return array_map(
            static fn (self $category): array => [
                'value' => $category->value,
                'label' => $category->label(),
            ],
            self::cases(),
        );
    }
}
