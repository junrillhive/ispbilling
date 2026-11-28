<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('subscribers', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('tenant_id')->nullable()->index();
            $table->string('account_number', 40)->unique();
            $table->foreignId('mikrotik_router_id')
                ->constrained('mikrotik_routers')
                ->cascadeOnDelete();
            $table->foreignId('internet_plan_id')
                ->nullable()
                ->constrained('internet_plans')
                ->nullOnDelete();

            $table->string('status', 32)->default('active')->index();
            $table->string('billing_type', 32)->default('paid')->index();
            $table->string('suspension_mode', 32)->nullable();
            $table->string('suspended_profile_name', 120)->nullable();
            $table->string('suspended_reason', 255)->nullable();
            $table->timestamp('suspended_at')->nullable();
            $table->timestamp('disconnected_at')->nullable();
            $table->timestamp('onboarded_at')->nullable();

            $table->string('full_name', 160)->nullable();
            $table->string('phone', 40)->nullable();
            $table->string('email', 191)->nullable();
            $table->string('messenger_link', 255)->nullable();

            $table->string('street_purok', 191)->nullable();
            $table->string('barangay', 120)->nullable();
            $table->string('city_municipality', 120)->nullable();
            $table->decimal('latitude', 10, 7)->nullable();
            $table->decimal('longitude', 10, 7)->nullable();
            $table->string('landmark', 255)->nullable();
            $table->text('notes')->nullable();

            $table->string('pppoe_username', 120);
            $table->text('pppoe_password')->nullable();
            $table->string('mikrotik_secret_id', 64)->nullable();
            $table->string('static_remote_address', 64)->nullable();
            $table->string('sync_status', 32)->default('not_synced')->index();
            $table->timestamp('last_synced_at')->nullable();
            $table->text('last_sync_error')->nullable();

            $table->date('installation_date')->nullable();
            $table->unsignedTinyInteger('billing_day')->nullable();
            $table->decimal('custom_monthly_fee', 10, 2)->nullable();
            $table->decimal('current_balance', 10, 2)->default(0);

            $table->string('onu_serial', 120)->nullable();
            $table->string('mac_address', 64)->nullable();
            $table->string('nap_box_code', 64)->nullable();
            $table->string('nap_port', 32)->nullable();

            $table->timestamps();
            $table->softDeletes();

            $table->index(['mikrotik_router_id', 'pppoe_username'], 'subscribers_router_username_index');
            $table->index(['tenant_id', 'status', 'billing_type'], 'subscribers_tenant_status_billing_index');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('subscribers');
    }
};
