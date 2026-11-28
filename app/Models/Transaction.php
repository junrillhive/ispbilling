<?php

namespace App\Models;

use App\Enums\PaymentMethod;
use App\Enums\TransactionStatus;
use Database\Factories\TransactionFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property int|null $tenant_id
 * @property string $receipt_number
 * @property string|null $reference_number
 * @property int $subscriber_id
 * @property int|null $invoice_id
 * @property int|null $collected_by_user_id
 * @property PaymentMethod $payment_method
 * @property string $amount
 * @property string $applied_to_invoice_amount
 * @property string $credited_to_wallet_amount
 * @property Carbon $paid_at
 * @property TransactionStatus $status
 * @property Carbon|null $voided_at
 * @property int|null $voided_by_user_id
 * @property string|null $void_reason
 * @property string|null $notes
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Fillable([
    'tenant_id',
    'receipt_number',
    'reference_number',
    'subscriber_id',
    'invoice_id',
    'collected_by_user_id',
    'payment_method',
    'amount',
    'applied_to_invoice_amount',
    'credited_to_wallet_amount',
    'paid_at',
    'status',
    'voided_at',
    'voided_by_user_id',
    'void_reason',
    'notes',
])]
class Transaction extends Model
{
    /** @use HasFactory<TransactionFactory> */
    use HasFactory;

    /**
     * Generate the next unique sequential Official Receipt number.
     */
    public static function nextReceiptNumber(string $prefix = 'OR-'): string
    {
        $cleanPrefix = trim($prefix) !== '' ? trim($prefix) : 'OR-';
        $sequence = ((int) static::query()->max('id')) + 1;

        do {
            $candidate = $cleanPrefix.str_pad((string) $sequence, 6, '0', STR_PAD_LEFT);
            $exists = static::query()->where('receipt_number', $candidate)->exists();
            $sequence++;
        } while ($exists);

        return $candidate;
    }

    /**
     * Get the subscriber who made this payment.
     *
     * @return BelongsTo<Subscriber, $this>
     */
    public function subscriber(): BelongsTo
    {
        return $this->belongsTo(Subscriber::class);
    }

    /**
     * Get the statement of account this payment was applied to.
     *
     * @return BelongsTo<Invoice, $this>
     */
    public function invoice(): BelongsTo
    {
        return $this->belongsTo(Invoice::class);
    }

    /**
     * Get the staff user who recorded this payment.
     *
     * @return BelongsTo<User, $this>
     */
    public function collectedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'collected_by_user_id');
    }

    /**
     * Get the staff user who voided this payment, if voided.
     *
     * @return BelongsTo<User, $this>
     */
    public function voidedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'voided_by_user_id');
    }

    /**
     * Format the transaction cleanly for Inertia serialization.
     *
     * @return array<string, mixed>
     */
    public function toClientArray(): array
    {
        return [
            'id' => $this->id,
            'receipt_number' => $this->receipt_number,
            'reference_number' => $this->reference_number ?? '',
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
            ] : null,
            'invoice_id' => $this->invoice_id,
            'invoice_number' => $this->relationLoaded('invoice') && $this->invoice !== null
                ? $this->invoice->invoice_number
                : null,
            'collected_by_name' => $this->relationLoaded('collectedBy') && $this->collectedBy !== null
                ? $this->collectedBy->name
                : 'System',
            'payment_method' => $this->payment_method->value,
            'payment_method_label' => $this->payment_method->label(),
            'amount' => (float) $this->amount,
            'applied_to_invoice_amount' => (float) $this->applied_to_invoice_amount,
            'credited_to_wallet_amount' => (float) $this->credited_to_wallet_amount,
            'paid_at' => $this->paid_at->toIso8601String(),
            'paid_at_formatted' => $this->paid_at->format('M d, Y h:i A'),
            'status' => $this->status->value,
            'status_label' => $this->status->label(),
            'voided_at' => $this->voided_at?->toIso8601String(),
            'voided_by_name' => $this->relationLoaded('voidedBy') && $this->voidedBy !== null
                ? $this->voidedBy->name
                : null,
            'void_reason' => $this->void_reason ?? '',
            'notes' => $this->notes ?? '',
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
            'invoice_id' => 'integer',
            'collected_by_user_id' => 'integer',
            'voided_by_user_id' => 'integer',
            'payment_method' => PaymentMethod::class,
            'amount' => 'decimal:2',
            'applied_to_invoice_amount' => 'decimal:2',
            'credited_to_wallet_amount' => 'decimal:2',
            'paid_at' => 'datetime',
            'status' => TransactionStatus::class,
            'voided_at' => 'datetime',
        ];
    }
}
