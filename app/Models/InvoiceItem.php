<?php

namespace App\Models;

use App\Enums\InvoiceItemType;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property int $invoice_id
 * @property InvoiceItemType $type
 * @property string $description
 * @property string $quantity
 * @property string $unit_price
 * @property string $amount
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Fillable([
    'invoice_id',
    'type',
    'description',
    'quantity',
    'unit_price',
    'amount',
])]
class InvoiceItem extends Model
{
    /**
     * Get the parent statement of account.
     *
     * @return BelongsTo<Invoice, $this>
     */
    public function invoice(): BelongsTo
    {
        return $this->belongsTo(Invoice::class);
    }

    /**
     * Format the invoice item for Inertia serialization.
     *
     * @return array{
     *     id: int,
     *     type: string,
     *     type_label: string,
     *     is_deduction: bool,
     *     description: string,
     *     quantity: float,
     *     unit_price: float,
     *     amount: float
     * }
     */
    public function toClientArray(): array
    {
        return [
            'id' => $this->id,
            'type' => $this->type->value,
            'type_label' => $this->type->label(),
            'is_deduction' => $this->type->isDeduction(),
            'description' => $this->description,
            'quantity' => (float) $this->quantity,
            'unit_price' => (float) $this->unit_price,
            'amount' => (float) $this->amount,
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
            'invoice_id' => 'integer',
            'type' => InvoiceItemType::class,
            'quantity' => 'decimal:2',
            'unit_price' => 'decimal:2',
            'amount' => 'decimal:2',
        ];
    }
}
