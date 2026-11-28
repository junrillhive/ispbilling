<?php

namespace Database\Seeders;

use App\Enums\MikrotikProtocol;
use App\Models\MikrotikRouter;
use Illuminate\Database\Seeder;

class MikrotikRouterSeeder extends Seeder
{
    /**
     * Seed a sample MikroTik router when explicitly invoked.
     */
    public function run(): void
    {
        MikrotikRouter::query()->firstOrCreate(
            ['host' => '192.168.88.1', 'port' => 8728],
            [
                'name' => 'Main Core Router',
                'protocol' => MikrotikProtocol::Api,
                'username' => 'admin',
                'password' => 'password',
                'verify_ssl' => false,
                'timeout_seconds' => 5,
                'is_active' => true,
                'is_default' => true,
                'location' => 'Main NOC',
            ],
        );
    }
}
