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
        Schema::table('internet_plans', function (Blueprint $table) {
            $table->string('category', 32)->default('residential')->after('code')->index();
            $table->string('billing_cycle', 32)->default('monthly')->after('monthly_price');
            $table->boolean('is_public')->default(true)->after('is_active')->index();
            $table->string('mikrotik_profile_id', 64)->nullable()->after('mikrotik_profile_name');
            $table->string('sync_status', 32)->default('not_synced')->after('is_public')->index();
            $table->timestamp('last_synced_at')->nullable()->after('sync_status');
            $table->text('last_sync_error')->nullable()->after('last_synced_at');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('internet_plans', function (Blueprint $table) {
            $table->dropIndex(['category']);
            $table->dropIndex(['is_public']);
            $table->dropIndex(['sync_status']);
            $table->dropColumn([
                'category',
                'billing_cycle',
                'is_public',
                'mikrotik_profile_id',
                'sync_status',
                'last_synced_at',
                'last_sync_error',
            ]);
        });
    }
};
