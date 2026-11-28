<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('subscribers', function (Blueprint $table): void {
            $table->boolean('exempt_from_auto_disconnection')
                ->default(false)
                ->after('credit_balance');
            $table->date('promise_to_pay_until')
                ->nullable()
                ->after('exempt_from_auto_disconnection');
            $table->string('promise_to_pay_note', 255)
                ->nullable()
                ->after('promise_to_pay_until');
        });
    }

    public function down(): void
    {
        Schema::table('subscribers', function (Blueprint $table): void {
            $table->dropColumn([
                'exempt_from_auto_disconnection',
                'promise_to_pay_until',
                'promise_to_pay_note',
            ]);
        });
    }
};
