<?php

namespace App\Enums;

enum InvoiceItemType: string
{
    case PlanCharge = 'plan_charge';
    case Proration = 'proration';
    case InstallationFee = 'installation_fee';
    case Equipment = 'equipment';
    case Rebate = 'rebate';
    case Discount = 'discount';
    case LateFee = 'late_fee';
    case CreditApplied = 'credit_applied';
    case Other = 'other';

    /**
     * Get the human-readable label for the invoice line item type.
     */
    public function label(): string
    {
        return match ($this) {
            self::PlanCharge => 'Monthly Plan Charge',
            self::Proration => 'Proration Adjustment',
            self::InstallationFee => 'Installation Fee',
            self::Equipment => 'Equipment / ONU Charge',
            self::Rebate => 'Rebate / Outage Credit',
            self::Discount => 'Discount',
            self::LateFee => 'Late Payment Fee',
            self::CreditApplied => 'Advance Credit Applied',
            self::Other => 'Other Charge',
        };
    }

    /**
     * Determine whether this item type reduces the invoice total.
     */
    public function isDeduction(): bool
    {
        return in_array($this, [self::Rebate, self::Discount, self::CreditApplied], true);
    }

    /**
     * Return all types formatted for Inertia frontend controls.
     *
     * @return list<array{value: string, label: string, is_deduction: bool}>
     */
    public static function options(): array
    {
        return array_map(
            static fn (self $type): array => [
                'value' => $type->value,
                'label' => $type->label(),
                'is_deduction' => $type->isDeduction(),
            ],
            self::cases(),
        );
    }
}
