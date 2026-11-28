<?php

namespace App\Enums;

enum SubscriberBillingType: string
{
    case Paid = 'paid';
    case Complimentary = 'complimentary';

    /**
     * Get the human-readable label for the billing type.
     */
    public function label(): string
    {
        return match ($this) {
            self::Paid => 'Regular Paid',
            self::Complimentary => 'Free / Complimentary (Employee)',
        };
    }

    /**
     * Return all billing types formatted for Inertia frontend controls.
     *
     * @return list<array{value: string, label: string}>
     */
    public static function options(): array
    {
        return array_map(
            static fn (self $type): array => [
                'value' => $type->value,
                'label' => $type->label(),
            ],
            self::cases(),
        );
    }
}
