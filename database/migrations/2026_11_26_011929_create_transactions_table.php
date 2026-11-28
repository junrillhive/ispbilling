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
        Schema::create('transactions', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('tenant_id')->nullable()->index();
            $table->string('receipt_number', 40)->unique();
            $table->string('reference_number', 120)->nullable()->index();
            $table->foreignId('subscriber_id')
                ->constrained('subscribers')
                ->cascadeOnDelete();
            $table->foreignId('invoice_id')
                ->nullable()
                ->constrained('invoices')
                ->nullOnDelete();
            $table->foreignId('collected_by_user_id')
                ->nullable()
                ->constrained('users')
                ->nullOnDelete();

            $table->string('payment_method', 32)->default('cash')->index();
            $table->decimal('amount', 10, 2);
            $table->decimal('applied_to_invoice_amount', 10, 2)->default(0);
            $table->decimal('credited_to_wallet_amount', 10, 2)->default(0);
            $table->timestamp('paid_at')->index();

            $table->string('status', 32)->default('posted')->index();
            $table->timestamp('voided_at')->nullable();
            $table->foreignId('voided_by_user_id')
                ->nullable()
                ->constrained('users')
                ->nullOnDelete();
            $table->string('void_reason', 255)->nullable();
            $table->text('notes')->nullable();

            $table->timestamps();

            $table->index(['subscriber_id', 'status', 'paid_at'], 'transactions_subscriber_status_paid_index');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('transactions');
    }
};
