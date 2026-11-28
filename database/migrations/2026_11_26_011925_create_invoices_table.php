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
        Schema::create('invoices', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('tenant_id')->nullable()->index();
            $table->string('invoice_number', 40)->unique();
            $table->foreignId('subscriber_id')
                ->constrained('subscribers')
                ->cascadeOnDelete();
            $table->foreignId('mikrotik_router_id')
                ->nullable()
                ->constrained('mikrotik_routers')
                ->nullOnDelete();

            $table->date('billing_period_start')->nullable();
            $table->date('billing_period_end')->nullable();
            $table->date('issue_date');
            $table->date('due_date')->index();

            $table->decimal('subtotal', 10, 2)->default(0);
            $table->decimal('discount_amount', 10, 2)->default(0);
            $table->decimal('tax_amount', 10, 2)->default(0);
            $table->decimal('penalty_amount', 10, 2)->default(0);
            $table->decimal('credit_applied_amount', 10, 2)->default(0);
            $table->decimal('total_amount', 10, 2)->default(0);
            $table->decimal('amount_paid', 10, 2)->default(0);
            $table->decimal('balance_due', 10, 2)->default(0);

            $table->string('status', 32)->default('unpaid')->index();
            $table->boolean('is_recurring')->default(true);
            $table->timestamp('late_fee_applied_at')->nullable();
            $table->timestamp('paid_at')->nullable();
            $table->timestamp('voided_at')->nullable();
            $table->string('void_reason', 255)->nullable();
            $table->text('notes')->nullable();

            $table->timestamps();

            $table->index(['subscriber_id', 'status', 'due_date'], 'invoices_subscriber_status_due_index');
            $table->index(['subscriber_id', 'is_recurring', 'billing_period_start'], 'invoices_recurring_period_index');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('invoices');
    }
};
