<?php

namespace Database\Factories;

use App\Enums\InvoiceStatus;
use App\Models\Invoice;
use App\Models\Subscriber;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Invoice>
 */
class InvoiceFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $dueDate = now()->addDays(7);

        return [
            'tenant_id' => null,
            'invoice_number' => 'SOA-'.fake()->unique()->numerify('######'),
            'subscriber_id' => Subscriber::factory(),
            'mikrotik_router_id' => null,
            'billing_period_start' => $dueDate->copy()->format('Y-m-d'),
            'billing_period_end' => $dueDate->copy()->addMonthNoOverflow()->subDay()->format('Y-m-d'),
            'issue_date' => now()->format('Y-m-d'),
            'due_date' => $dueDate->format('Y-m-d'),
            'subtotal' => 1299.00,
            'discount_amount' => 0,
            'tax_amount' => 0,
            'penalty_amount' => 0,
            'credit_applied_amount' => 0,
            'total_amount' => 1299.00,
            'amount_paid' => 0,
            'balance_due' => 1299.00,
            'status' => InvoiceStatus::Unpaid,
            'is_recurring' => true,
            'late_fee_applied_at' => null,
            'paid_at' => null,
            'voided_at' => null,
            'void_reason' => null,
            'notes' => null,
        ];
    }
}
