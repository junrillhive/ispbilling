<?php

namespace Database\Factories;

use App\Enums\InternetPlanCategory;
use App\Enums\SubscriberSyncStatus;
use App\Models\InternetPlan;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<InternetPlan>
 */
class InternetPlanFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $speed = fake()->randomElement([50, 100, 150, 200, 300]);
        $price = match ($speed) {
            50 => 999.00,
            100 => 1299.00,
            150 => 1499.00,
            200 => 1799.00,
            default => 2499.00,
        };

        return [
            'tenant_id' => null,
            'mikrotik_router_id' => null,
            'name' => sprintf('Fiber %d Mbps', $speed),
            'code' => sprintf('PLAN-%dM', $speed),
            'category' => InternetPlanCategory::Residential,
            'mikrotik_profile_name' => sprintf('fiber-%dmbps', $speed),
            'mikrotik_profile_id' => null,
            'download_mbps' => $speed,
            'upload_mbps' => $speed,
            'rate_limit' => sprintf('%dM/%dM', $speed, $speed),
            'monthly_price' => $price,
            'billing_cycle' => 'monthly',
            'is_active' => true,
            'is_public' => true,
            'sync_status' => SubscriberSyncStatus::Synced,
            'last_synced_at' => now(),
            'last_sync_error' => null,
        ];
    }

    /**
     * Mark the plan as a Business tier plan.
     */
    public function business(): static
    {
        return $this->state(fn (): array => [
            'category' => InternetPlanCategory::Business,
        ]);
    }

    /**
     * Mark the plan as an internal / complimentary plan hidden from public portals.
     */
    public function complimentary(): static
    {
        return $this->state(fn (): array => [
            'category' => InternetPlanCategory::Complimentary,
            'monthly_price' => 0.00,
            'is_public' => false,
        ]);
    }

    /**
     * Mark the plan as inactive / legacy.
     */
    public function inactive(): static
    {
        return $this->state(fn (): array => [
            'is_active' => false,
            'is_public' => false,
        ]);
    }
}
