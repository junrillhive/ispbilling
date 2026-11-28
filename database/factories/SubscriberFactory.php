<?php

namespace Database\Factories;

use App\Enums\SubscriberBillingType;
use App\Enums\SubscriberStatus;
use App\Enums\SubscriberSyncStatus;
use App\Models\InternetPlan;
use App\Models\MikrotikRouter;
use App\Models\Subscriber;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Subscriber>
 */
class SubscriberFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $installDate = fake()->dateTimeBetween('-1 year', 'now');
        $billingDay = (int) $installDate->format('j');

        return [
            'tenant_id' => null,
            'account_number' => 'SUB-'.fake()->unique()->numerify('#####'),
            'mikrotik_router_id' => MikrotikRouter::factory(),
            'internet_plan_id' => InternetPlan::factory(),
            'status' => SubscriberStatus::Active,
            'billing_type' => SubscriberBillingType::Paid,
            'suspension_mode' => null,
            'suspended_profile_name' => null,
            'suspended_reason' => null,
            'suspended_at' => null,
            'disconnected_at' => null,
            'onboarded_at' => now(),
            'full_name' => fake()->name(),
            'phone' => '09'.fake()->numerify('#########'),
            'email' => fake()->safeEmail(),
            'messenger_link' => null,
            'street_purok' => 'Purok '.fake()->numberBetween(1, 7),
            'barangay' => 'Poblacion',
            'city_municipality' => 'San Carlos',
            'latitude' => null,
            'longitude' => null,
            'landmark' => null,
            'notes' => null,
            'pppoe_username' => strtolower(fake()->unique()->userName()).'_pppoe',
            'pppoe_password' => 'pppoe-secret-123',
            'mikrotik_secret_id' => '*'.fake()->numberBetween(1, 500),
            'static_remote_address' => null,
            'sync_status' => SubscriberSyncStatus::Synced,
            'last_synced_at' => now(),
            'last_sync_error' => null,
            'installation_date' => $installDate->format('Y-m-d'),
            'billing_day' => $billingDay,
            'custom_monthly_fee' => null,
            'current_balance' => 0,
            'onu_serial' => strtoupper(fake()->bothify('HWTC########')),
            'mac_address' => strtoupper(fake()->macAddress()),
            'nap_box_code' => 'NAP-0'.fake()->numberBetween(1, 9),
            'nap_port' => (string) fake()->numberBetween(1, 8),
        ];
    }

    /**
     * Place the subscriber on the Waiting List pending onboarding.
     */
    public function pendingOnboarding(): static
    {
        return $this->state(fn (): array => [
            'status' => SubscriberStatus::PendingOnboarding,
            'full_name' => null,
            'phone' => null,
            'email' => null,
            'street_purok' => null,
            'barangay' => null,
            'city_municipality' => null,
            'installation_date' => null,
            'billing_day' => null,
            'onboarded_at' => null,
        ]);
    }

    /**
     * Mark the subscriber as a Free / Complimentary (Employee) account.
     */
    public function complimentary(): static
    {
        return $this->state(fn (): array => [
            'billing_type' => SubscriberBillingType::Complimentary,
            'billing_day' => null,
        ]);
    }

    /**
     * Mark the subscriber as suspended.
     */
    public function suspended(): static
    {
        return $this->state(fn (): array => [
            'status' => SubscriberStatus::Suspended,
            'suspended_at' => now(),
            'suspended_reason' => 'Overdue statement',
        ]);
    }
}
