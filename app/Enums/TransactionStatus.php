<?php

namespace App\Enums;

enum TransactionStatus: string
{
    case Posted = 'posted';
    case Voided = 'voided';

    /**
     * Get the human-readable label for the transaction status.
     */
    public function label(): string
    {
        return match ($this) {
            self::Posted => 'Posted',
            self::Voided => 'Voided',
        };
    }
}
