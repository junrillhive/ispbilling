<?php

namespace Database\Factories;

use App\Enums\SettingsTab;
use App\Models\Setting;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Setting>
 */
class SettingFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $group = SettingsTab::General->value;
        $key = fake()->unique()->slug(2);

        return [
            'tenant_id' => null,
            'router_id' => null,
            'scope_key' => Setting::buildScopeKey($group, $key),
            'group' => $group,
            'key' => $key,
            'value' => Setting::encodeValue(fake()->word()),
            'is_encrypted' => false,
        ];
    }

    /**
     * Scope the setting to a specific router.
     */
    public function forRouter(int $routerId, ?int $tenantId = null): static
    {
        return $this->state(fn (array $attributes): array => [
            'tenant_id' => $tenantId,
            'router_id' => $routerId,
            'scope_key' => Setting::buildScopeKey(
                group: (string) $attributes['group'],
                key: (string) $attributes['key'],
                tenantId: $tenantId,
                routerId: $routerId,
            ),
        ]);
    }

    /**
     * Store the setting with encrypted value payload.
     */
    public function encrypted(mixed $plainValue = 'secret-token'): static
    {
        return $this->state(fn (): array => [
            'value' => Setting::encodeValue($plainValue, true),
            'is_encrypted' => true,
        ]);
    }
}
