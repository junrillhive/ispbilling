<?php

namespace Database\Factories;

use App\Enums\MikrotikProtocol;
use App\Models\MikrotikRouter;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<MikrotikRouter>
 */
class MikrotikRouterFactory extends Factory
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
            'name' => 'Core Router '.fake()->numerify('##'),
            'host' => fake()->localIpv4(),
            'protocol' => MikrotikProtocol::Api,
            'port' => 8728,
            'username' => 'billing-api',
            'password' => 'router-secret-password',
            'verify_ssl' => false,
            'timeout_seconds' => 5,
            'is_active' => true,
            'is_default' => false,
            'location' => 'Main POP',
            'notes' => null,
            'last_status' => 'untested',
            'last_connected_at' => null,
            'last_error' => null,
            'router_identity' => null,
            'routeros_version' => null,
            'board_name' => null,
            'uptime' => null,
        ];
    }

    /**
     * Configure the router to use RouterOS v7 REST HTTPS.
     */
    public function restHttps(): static
    {
        return $this->state(fn (): array => [
            'protocol' => MikrotikProtocol::RestHttps,
            'port' => 443,
        ]);
    }

    /**
     * Mark the router as online with discovered RouterOS metadata.
     */
    public function online(): static
    {
        return $this->state(fn (): array => [
            'last_status' => 'online',
            'last_connected_at' => now(),
            'last_error' => null,
            'router_identity' => 'Core-CCR2004',
            'routeros_version' => '7.16.1 (stable)',
            'board_name' => 'CCR2004-16G-2S+',
            'uptime' => '12d4h15m',
        ]);
    }
}
