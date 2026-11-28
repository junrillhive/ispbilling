<?php

namespace Database\Factories;

use App\Enums\PaymentMethod;
use App\Enums\TransactionStatus;
use App\Models\Subscriber;
use App\Models\Transaction;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Transaction>
 */
class TransactionFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'tenant_id' => null,
            'receipt_number' => 'OR-'.fake()->unique()->numerify('######'),
            'reference_number' => null,
            'subscriber_id' => Subscriber::factory(),
            'invoice_id' => null,
            'collected_by_user_id' => null,
            'payment_method' => PaymentMethod::Cash,
            'amount' => 1299.00,
            'applied_to_invoice_amount' => 1299.00,
            'credited_to_wallet_amount' => 0,
            'paid_at' => now(),
            'status' => TransactionStatus::Posted,
            'voided_at' => null,
            'voided_by_user_id' => null,
            'void_reason' => null,
            'notes' => null,
        ];
    }
}
