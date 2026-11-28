<?php

namespace Database\Seeders;

use App\Models\Setting;
use App\Services\SettingsManager;
use Illuminate\Database\Seeder;

class SettingSeeder extends Seeder
{
    /**
     * Seed default system settings without overwriting existing values.
     */
    public function run(): void
    {
        $manager = app(SettingsManager::class);

        foreach ($manager->defaults() as $group => $items) {
            foreach ($items as $key => $defaultValue) {
                $isEncrypted = in_array($key, ['smtp_password', 'map_api_key'], true);

                Setting::query()->firstOrCreate(
                    [
                        'scope_key' => Setting::buildScopeKey($group, $key),
                    ],
                    [
                        'tenant_id' => null,
                        'router_id' => null,
                        'group' => $group,
                        'key' => $key,
                        'value' => Setting::encodeValue($defaultValue, $isEncrypted),
                        'is_encrypted' => $isEncrypted,
                    ],
                );
            }
        }

        $manager->forgetCache();
    }
}
