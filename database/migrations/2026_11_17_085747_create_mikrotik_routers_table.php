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
        Schema::create('mikrotik_routers', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('tenant_id')->nullable()->index();
            $table->string('name', 120);
            $table->string('host', 255);
            $table->string('protocol', 32)->default('api');
            $table->unsignedInteger('port')->default(8728);
            $table->string('username', 120);
            $table->text('password');
            $table->boolean('verify_ssl')->default(false);
            $table->unsignedSmallInteger('timeout_seconds')->default(5);
            $table->boolean('is_active')->default(true);
            $table->boolean('is_default')->default(false);
            $table->string('location', 255)->nullable();
            $table->text('notes')->nullable();
            $table->string('last_status', 32)->default('untested');
            $table->timestamp('last_connected_at')->nullable();
            $table->text('last_error')->nullable();
            $table->string('router_identity', 191)->nullable();
            $table->string('routeros_version', 64)->nullable();
            $table->string('board_name', 120)->nullable();
            $table->string('uptime', 64)->nullable();
            $table->timestamps();

            $table->index(['tenant_id', 'is_active'], 'mikrotik_routers_tenant_active_index');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('mikrotik_routers');
    }
};
