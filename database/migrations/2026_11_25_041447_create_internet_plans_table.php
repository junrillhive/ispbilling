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
        Schema::create('internet_plans', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('tenant_id')->nullable()->index();
            $table->foreignId('mikrotik_router_id')
                ->nullable()
                ->constrained('mikrotik_routers')
                ->nullOnDelete();
            $table->string('name', 120);
            $table->string('code', 64)->nullable();
            $table->string('mikrotik_profile_name', 120);
            $table->unsignedInteger('download_mbps')->nullable();
            $table->unsignedInteger('upload_mbps')->nullable();
            $table->string('rate_limit', 191)->nullable();
            $table->decimal('monthly_price', 10, 2)->default(0);
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->index(['tenant_id', 'is_active'], 'internet_plans_tenant_active_index');
            $table->index(['mikrotik_router_id', 'mikrotik_profile_name'], 'internet_plans_router_profile_index');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('internet_plans');
    }
};
