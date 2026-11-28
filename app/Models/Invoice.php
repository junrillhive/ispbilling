<?php

namespace App\Models;

use App\Enums\InvoiceStatus;
use Database\Factories\InvoiceFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property int|null $tenant_id
 * @property string $invoice_number
 * @property int $subscriber_id
 * @property int|null $mikrotik_router_id
 * @property Carbon|null $billing_period_start
 * @property Carbon|null $billing_period_end
 * @property Carbon $issue_date
 * @property Carbon $due_date
 * @property string $subtotal
 * @property string $discount_amount
 * @property string $tax_amount
 * @property string $penalty_amount
 * @property string $credit_applied_amount
 * @property string $total_amount
 * @property string $amount_paid
 * @property string $balance_due
 * @property InvoiceStatus $status
 * @property bool $is_recurring
 * @property Carbon|null $late_fee_applied_at
 * @property Carbon|null $paid_at
 * @property Carbon|null $voided_at
 * @property string|null $void_reason
 * @property string|null $notes
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Fillable([
    'tenant_id',
    'invoice_number',
    'subscriber_id',
    'mikrotik_router_id',
    'billing_period_start',
    'billing_period_end',
    'issue_date',
    'due_date',
    'subtotal',
    'discount_amount',
    'tax_amount',
    'penalty_amount',
    'credit_applied_amount',
    'total_amount',
    'amount_paid',
    'balance_due',
    'status',
    'is_recurring',
    'late_fee_applied_at',
    'paid_at',
    'voided_at',
    'void_reason',
    'notes',
])]
class Invoice extends Model
{
    /** @use HasFactory<InvoiceFactory> */
    use HasFactory;

    /**
     * Generate the next unique sequential Statement of Account number.
     */
    public static function nextInvoiceNumber(string $prefix = 'SOA-'): string
    {
        $cleanPrefix = trim($prefix) !== '' ? trim($prefix) : 'SOA-';
        $sequence = ((int) static::query()->max('id')) + 1;

        do {
            $candidate = $cleanPrefix.str_pad((string) $sequence, 6, '0', STR_PAD_LEFT);
            $exists = static::query()->where('invoice_number', $candidate)->exists();
            $sequence++;
        } while ($exists);

        return $candidate;
    }

    /**
     * Get the subscriber billed on this statement.
     *
     * @return BelongsTo<Subscriber, $this>
     */
    public function subscriber(): BelongsTo
    {
        return $this->belongsTo(Subscriber::class);
    }

    /**
     * Get the router associated with this statement.
     *
     * @return BelongsTo<MikrotikRouter, $this>
     */
    public function router(): BelongsTo
    {
        return $this->belongsTo(MikrotikRouter::class, 'mikrotik_router_id');
    }

    /**
     * Get the itemized charges, rebates, and credits on this statement.
     *
     * @return HasMany<InvoiceItem, $this>
     */
    public function items(): HasMany
    {
        return $this->hasMany(InvoiceItem::class)->orderBy('id');
    }

    /**
     * Get payment transactions applied to this statement.
     *
     * @return HasMany<Transaction, $this>
     */
    public function transactions(): HasMany
    {
        return $this->hasMany(Transaction::class)->orderByDesc('paid_at');
    }

    /**
     * Format the invoice cleanly for Inertia serialization.
     *
     * @return array<string, mixed>
     */
    public function toClientArray(): array
    {
        return [
            'id' => $this->id,
            'invoice_number' => $this->invoice_number,
            'subscriber_id' => $this->subscriber_id,
            'subscriber' => $this->relationLoaded('subscriber') && $this->subscriber !== null ? [
                'id' => $this->subscriber->id,
                'account_number' => $this->subscriber->account_number,
                'display_name' => $this->subscriber->full_name !== null && trim($this->subscriber->full_name) !== ''
                    ? $this->subscriber->full_name
                    : $this->subscriber->pppoe_username,
                'pppoe_username' => $this->subscriber->pppoe_username,
                'phone' => $this->subscriber->phone ?? '',
                'formatted_address' => $this->subscriber->formattedAddress(),
                'status' => $this->subscriber->status->value,
                'credit_balance' => (float) $this->subscriber->credit_balance,
                'plan_name' => $this->subscriber->relationLoaded('internetPlan') && $this->subscriber->internetPlan !== null
                    ? $this->subscriber->internetPlan->name
                    : null,
            ] : null,
            'mikrotik_router_id' => $this->mikrotik_router_id,
            'router_name' => $this->relationLoaded('router') && $this->router !== null
                ? $this->router->name
                : null,
            'billing_period_start' => $this->billing_period_start?->format('Y-m-d'),
            'billing_period_end' => $this->billing_period_end?->format('Y-m-d'),
            'issue_date' => $this->issue_date->format('Y-m-d'),
            'due_date' => $this->due_date->format('Y-m-d'),
            'subtotal' => (float) $this->subtotal,
            'discount_amount' => (float) $this->discount_amount,
            'tax_amount' => (float) $this->tax_amount,
            'penalty_amount' => (float) $this->penalty_amount,
            'credit_applied_amount' => (float) $this->credit_applied_amount,
            'total_amount' => (float) $this->total_amount,
            'amount_paid' => (float) $this->amount_paid,
            'balance_due' => (float) $this->balance_due,
            'status' => $this->status->value,
            'status_label' => $this->status->label(),
            'is_open' => $this->status->isOpen(),
            'is_recurring' => $this->is_recurring,
            'late_fee_applied_at' => $this->late_fee_applied_at?->toIso8601String(),
            'paid_at' => $this->paid_at?->toIso8601String(),
            'voided_at' => $this->voided_at?->toIso8601String(),
            'void_reason' => $this->void_reason,
            'notes' => $this->notes ?? '',
            'items' => $this->relationLoaded('items')
                ? $this->items->map(static fn (InvoiceItem $item): array => $item->toClientArray())->values()->all()
                : [],
        ];
    }

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'tenant_id' => 'integer',
            'subscriber_id' => 'integer',
            'mikrotik_router_id' => 'integer',
            'billing_period_start' => 'date',
            'billing_period_end' => 'date',
            'issue_date' => 'date',
            'due_date' => 'date',
            'subtotal' => 'decimal:2',
            'discount_amount' => 'decimal:2',
            'tax_amount' => 'decimal:2',
            'penalty_amount' => 'decimal:2',
            'credit_applied_amount' => 'decimal:2',
            'total_amount' => 'decimal:2',
            'amount_paid' => 'decimal:2',
            'balance_due' => 'decimal:2',
            'status' => InvoiceStatus::class,
            'is_recurring' => 'boolean',
            'late_fee_applied_at' => 'datetime',
            'paid_at' => 'datetime',
            'voided_at' => 'datetime',
        ];
    }
}
