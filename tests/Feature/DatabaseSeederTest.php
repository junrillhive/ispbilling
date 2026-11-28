<?php

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Support\Facades\Hash;

test('seeds a verified default admin account that can authenticate', function () {
    $this->seed(DatabaseSeeder::class);

    $admin = User::query()->where('email', 'admin@example.com')->firstOrFail();

    expect($admin->name)->toBe('Admin');
    expect($admin->hasVerifiedEmail())->toBeTrue();

    $response = $this->post(route('login.store'), [
        'email' => 'admin@example.com',
        'password' => 'password',
    ]);

    $this->assertAuthenticatedAs($admin);
    $response->assertRedirect(route('dashboard', absolute: false));
    $this->get(route('dashboard'))->assertOk();
});

test('verifies without duplicating or overwriting an existing admin account when re-seeded', function () {
    User::factory()->unverified()->create([
        'name' => 'Custom Admin',
        'email' => 'admin@example.com',
        'password' => 'custom-password',
    ]);

    $this->seed(DatabaseSeeder::class);

    expect(User::query()->where('email', 'admin@example.com')->count())->toBe(1);

    $admin = User::query()->where('email', 'admin@example.com')->firstOrFail();

    expect($admin->name)->toBe('Custom Admin');
    expect($admin->hasVerifiedEmail())->toBeTrue();
    expect(Hash::check('custom-password', $admin->password))->toBeTrue();
});
