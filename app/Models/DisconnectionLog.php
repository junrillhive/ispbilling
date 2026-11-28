<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property int|null $tenant_id
 * @property int $subscriber_id
 * @property int|null $mikrotik_router_id
 * @property int|null $invoice_id
 * @property int|null $triggered_by_user_id
 * @property string $action
 * @property string $trigger_source
 * @property string|null $suspension_mode
 * @property string|null $profile_applied
 * @property bool $router_synced
 * @property string|null $message
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Fillable([
    'tenant_id',
    'subscriber_id',
    'mikrotik_router_id',
    'invoice_id',
    'triggered_by_user_id',
    'action',
    'trigger_source',
    'suspension_mode',
    'profile_applied',
    'router_synced',
    'message',
])]
class DisconnectionLog extends Model
{
    /**
     * @return BelongsTo<Subscriber, $this>
     */
    public function subscriber(): BelongsTo
    {
        return $this->belongsTo(Subscriber::class);
    }

    /**
     * @return BelongsTo<MikrotikRouter, $this>
     */
    public function router(): BelongsTo
    {
        return $this->belongsTo(MikrotikRouter::class, 'mikrotik_router_id');
    }

    /**
     * @return BelongsTo<Invoice, $this>
     */
    public function invoice(): BelongsTo
    {
        return $this->belongsTo(Invoice::class);
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function triggeredBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'triggered_by_user_id');
    }

    /**
     * Format the disconnection log entry for Inertia serialization.
     *
     * @return array<string, mixed>
     */
    public function toClientArray(): array
    {
        $actionLabels = [
            'disconnected_overdue' => 'Overdue Cut-Off',
            'reconnected_payment' => 'Auto-Reconnected (Payment)',
            'manual_suspend' => 'Manual Suspend',
            'manual_reconnect' => 'Manual Reconnect',
        ];

        return [
            'id' => $this->id,
            'subscriber_id' => $this->subscriber_id,
            'subscriber' => $this->relationLoaded('subscriber') && $this->subscriber !== null ? [
                'id' => $this->subscriber->id,
                'account_number' => $this->subscriber->account_number,
                'display_name' => ($this->subscriber->full_name !== null && trim($this->subscriber->full_name) !== '')
                    ? $this->subscriber->full_name
                    : $this->subscriber->pppoe_username,
                'pppoe_username' => $this->subscriber->pppoe_username,
            ] : null,
            'router_name' => $this->relationLoaded('router') && $this->router !== null
                ? $this->router->name
                : null,
            'invoice_number' => $this->relationLoaded('invoice') && $this->invoice !== null
                ? $this->invoice->invoice_number
                : null,
            'triggered_by_name' => $this->relationLoaded('triggeredBy') && $this->triggeredBy !== null
                ? $this->triggeredBy->name
                : 'System Scheduler',
            'action' => $this->action,
            'action_label' => $actionLabels[$this->action] ?? ucfirst(str_replace('_', ' ', $this->action)),
            'trigger_source' => $this->trigger_source,
            'suspension_mode' => $this->suspension_mode,
            'profile_applied' => $this->profile_applied,
            'router_synced' => $this->router_synced,
            'message' => $this->message ?? '',
            'created_at' => $this->created_at?->format('M d, Y g:i A') ?? '',
        ];
    }

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'tenant_id' => 'integer',
            'subscriber_id' => 'integer',
            'mikrotik_router_id' => 'integer',
            'invoice_id' => 'integer',
            'triggered_by_user_id' => 'integer',
            'router_synced' => 'boolean',
        ];
    }
}
