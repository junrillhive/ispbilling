<?php

namespace App\Models;

use App\Enums\SubscriberBillingType;
use App\Enums\SubscriberStatus;
use App\Enums\SubscriberSyncStatus;
use App\Enums\SuspensionMode;
use Database\Factories\SubscriberFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property int|null $tenant_id
 * @property string $account_number
 * @property int $mikrotik_router_id
 * @property int|null $internet_plan_id
 * @property SubscriberStatus $status
 * @property SubscriberBillingType $billing_type
 * @property SuspensionMode|null $suspension_mode
 * @property string|null $suspended_profile_name
 * @property string|null $suspended_reason
 * @property Carbon|null $suspended_at
 * @property Carbon|null $disconnected_at
 * @property Carbon|null $onboarded_at
 * @property string|null $full_name
 * @property string|null $phone
 * @property string|null $email
 * @property string|null $messenger_link
 * @property string|null $street_purok
 * @property string|null $barangay
 * @property string|null $city_municipality
 * @property string|null $latitude
 * @property string|null $longitude
 * @property string|null $landmark
 * @property string|null $notes
 * @property string $pppoe_username
 * @property string|null $pppoe_password
 * @property string|null $mikrotik_secret_id
 * @property string|null $static_remote_address
 * @property SubscriberSyncStatus $sync_status
 * @property Carbon|null $last_synced_at
 * @property string|null $last_sync_error
 * @property Carbon|null $installation_date
 * @property int|null $billing_day
 * @property string|null $custom_monthly_fee
 * @property string $current_balance
 * @property string $credit_balance
 * @property bool $exempt_from_auto_disconnection
 * @property Carbon|null $promise_to_pay_until
 * @property string|null $promise_to_pay_note
 * @property string|null $onu_serial
 * @property string|null $mac_address
 * @property string|null $nap_box_code
 * @property string|null $nap_port
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property Carbon|null $deleted_at
 */
#[Fillable([
    'tenant_id',
    'account_number',
    'mikrotik_router_id',
    'internet_plan_id',
    'status',
    'billing_type',
    'suspension_mode',
    'suspended_profile_name',
    'suspended_reason',
    'suspended_at',
    'disconnected_at',
    'onboarded_at',
    'full_name',
    'phone',
    'email',
    'messenger_link',
    'street_purok',
    'barangay',
    'city_municipality',
    'latitude',
    'longitude',
    'landmark',
    'notes',
    'pppoe_username',
    'pppoe_password',
    'mikrotik_secret_id',
    'static_remote_address',
    'sync_status',
    'last_synced_at',
    'last_sync_error',
    'installation_date',
    'billing_day',
    'custom_monthly_fee',
    'current_balance',
    'credit_balance',
    'exempt_from_auto_disconnection',
    'promise_to_pay_until',
    'promise_to_pay_note',
    'onu_serial',
    'mac_address',
    'nap_box_code',
    'nap_port',
])]
#[Hidden(['pppoe_password'])]
class Subscriber extends Model
{
    /** @use HasFactory<SubscriberFactory> */
    use HasFactory, SoftDeletes;

    /**
     * Generate the next unique subscriber account number using system settings.
     */
    public static function nextAccountNumber(string $prefix = 'SUB-', int $padding = 5): string
    {
        $cleanPrefix = trim($prefix) !== '' ? trim($prefix) : 'SUB-';
        $safePadding = max(3, min(10, $padding));

        $latestId = (int) static::withTrashed()->max('id');
        $sequence = $latestId + 1;

        do {
            $candidate = $cleanPrefix.str_pad((string) $sequence, $safePadding, '0', STR_PAD_LEFT);
            $exists = static::withTrashed()->where('account_number', $candidate)->exists();
            $sequence++;
        } while ($exists);

        return $candidate;
    }

    /**
     * Get the MikroTik router managing this subscriber's PPPoE secret.
     *
     * @return BelongsTo<MikrotikRouter, $this>
     */
    public function router(): BelongsTo
    {
        return $this->belongsTo(MikrotikRouter::class, 'mikrotik_router_id');
    }

    /**
     * Get the internet plan assigned to this subscriber.
     *
     * @return BelongsTo<InternetPlan, $this>
     */
    public function internetPlan(): BelongsTo
    {
        return $this->belongsTo(InternetPlan::class, 'internet_plan_id');
    }

    /**
     * Get statements of account billed to this subscriber.
     *
     * @return HasMany<Invoice, $this>
     */
    public function invoices(): HasMany
    {
        return $this->hasMany(Invoice::class)->orderByDesc('due_date')->orderByDesc('id');
    }

    /**
     * Get payment transactions recorded for this subscriber.
     *
     * @return HasMany<Transaction, $this>
     */
    public function transactions(): HasMany
    {
        return $this->hasMany(Transaction::class)->orderByDesc('paid_at')->orderByDesc('id');
    }

    /**
     * Get disconnection and auto-reconnection audit logs for this subscriber.
     *
     * @return HasMany<DisconnectionLog, $this>
     */
    public function disconnectionLogs(): HasMany
    {
        return $this->hasMany(DisconnectionLog::class)->orderByDesc('created_at')->orderByDesc('id');
    }

    /**
     * Determine whether the subscriber has an active Promise-to-Pay hold on the given date.
     */
    public function isHeldByPromiseToPay(?Carbon $asOf = null): bool
    {
        if ($this->promise_to_pay_until === null) {
            return false;
        }

        $reference = ($asOf !== null ? $asOf->copy() : Carbon::today())->startOfDay();

        return $this->promise_to_pay_until->copy()->startOfDay()->gte($reference);
    }

    /**
     * Resolve the MikroTik disconnection profile name (router override first, then global setting).
     */
    public function effectiveDisconnectionProfile(string $globalFallback = 'PaymentDisconnection'): string
    {
        if ($this->relationLoaded('router') && $this->router !== null) {
            $routerOverride = trim((string) ($this->router->disconnection_profile_name ?? ''));

            if ($routerOverride !== '') {
                return $routerOverride;
            }
        }

        $cleanGlobal = trim($globalFallback);

        return $cleanGlobal !== '' ? $cleanGlobal : 'PaymentDisconnection';
    }

    /**
     * Resolve the effective monthly fee factoring complimentary status and custom overrides.
     */
    public function effectiveMonthlyFee(): float
    {
        if ($this->billing_type === SubscriberBillingType::Complimentary) {
            return 0.0;
        }

        if ($this->custom_monthly_fee !== null) {
            return (float) $this->custom_monthly_fee;
        }

        return $this->internetPlan !== null ? (float) $this->internetPlan->monthly_price : 0.0;
    }

    /**
     * Format the full service address for display.
     */
    public function formattedAddress(): string
    {
        $parts = array_values(array_filter([
            $this->street_purok,
            $this->barangay !== null && $this->barangay !== '' ? 'Brgy. '.$this->barangay : null,
            $this->city_municipality,
        ], static fn (?string $part): bool => $part !== null && trim($part) !== ''));

        return implode(', ', $parts);
    }

    /**
     * Format the subscriber record safely for Inertia serialization.
     *
     * @return array<string, mixed>
     */
    public function toClientArray(): array
    {
        return [
            'id' => $this->id,
            'account_number' => $this->account_number,
            'mikrotik_router_id' => $this->mikrotik_router_id,
            'router' => $this->relationLoaded('router') && $this->router !== null ? [
                'id' => $this->router->id,
                'name' => $this->router->name,
                'host' => $this->router->host,
                'location' => $this->router->location ?? '',
                'disconnection_profile_name' => $this->router->disconnection_profile_name ?? '',
            ] : null,
            'internet_plan_id' => $this->internet_plan_id,
            'internet_plan' => $this->relationLoaded('internetPlan') && $this->internetPlan !== null
                ? $this->internetPlan->toClientArray()
                : null,
            'status' => $this->status->value,
            'status_label' => $this->status->label(),
            'billing_type' => $this->billing_type->value,
            'billing_type_label' => $this->billing_type->label(),
            'suspension_mode' => $this->suspension_mode?->value,
            'suspended_profile_name' => $this->suspended_profile_name ?? '',
            'suspended_reason' => $this->suspended_reason ?? '',
            'suspended_at' => $this->suspended_at?->toIso8601String(),
            'disconnected_at' => $this->disconnected_at?->toIso8601String(),
            'onboarded_at' => $this->onboarded_at?->toIso8601String(),
            'full_name' => $this->full_name ?? '',
            'display_name' => ($this->full_name !== null && trim($this->full_name) !== '')
                ? $this->full_name
                : $this->pppoe_username,
            'phone' => $this->phone ?? '',
            'email' => $this->email ?? '',
            'messenger_link' => $this->messenger_link ?? '',
            'street_purok' => $this->street_purok ?? '',
            'barangay' => $this->barangay ?? '',
            'city_municipality' => $this->city_municipality ?? '',
            'formatted_address' => $this->formattedAddress(),
            'latitude' => $this->latitude !== null ? (float) $this->latitude : null,
            'longitude' => $this->longitude !== null ? (float) $this->longitude : null,
            'landmark' => $this->landmark ?? '',
            'notes' => $this->notes ?? '',
            'pppoe_username' => $this->pppoe_username,
            'has_pppoe_password' => $this->pppoe_password !== null && $this->pppoe_password !== '',
            'mikrotik_secret_id' => $this->mikrotik_secret_id,
            'static_remote_address' => $this->static_remote_address ?? '',
            'sync_status' => $this->sync_status->value,
            'sync_status_label' => $this->sync_status->label(),
            'last_synced_at' => $this->last_synced_at?->toIso8601String(),
            'last_sync_error' => $this->last_sync_error,
            'installation_date' => $this->installation_date?->format('Y-m-d'),
            'billing_day' => $this->billing_day,
            'custom_monthly_fee' => $this->custom_monthly_fee !== null ? (float) $this->custom_monthly_fee : null,
            'effective_monthly_fee' => $this->effectiveMonthlyFee(),
            'current_balance' => (float) $this->current_balance,
            'credit_balance' => (float) $this->credit_balance,
            'exempt_from_auto_disconnection' => $this->exempt_from_auto_disconnection,
            'promise_to_pay_until' => $this->promise_to_pay_until?->format('Y-m-d'),
            'promise_to_pay_note' => $this->promise_to_pay_note ?? '',
            'is_held_by_promise_to_pay' => $this->isHeldByPromiseToPay(),
            'onu_serial' => $this->onu_serial ?? '',
            'mac_address' => $this->mac_address ?? '',
            'nap_box_code' => $this->nap_box_code ?? '',
            'nap_port' => $this->nap_port ?? '',
            'created_at' => $this->created_at?->toIso8601String(),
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
            'mikrotik_router_id' => 'integer',
            'internet_plan_id' => 'integer',
            'status' => SubscriberStatus::class,
            'billing_type' => SubscriberBillingType::class,
            'suspension_mode' => SuspensionMode::class,
            'suspended_at' => 'datetime',
            'disconnected_at' => 'datetime',
            'onboarded_at' => 'datetime',
            'latitude' => 'decimal:7',
            'longitude' => 'decimal:7',
            'pppoe_password' => 'encrypted',
            'sync_status' => SubscriberSyncStatus::class,
            'last_synced_at' => 'datetime',
            'installation_date' => 'date',
            'billing_day' => 'integer',
            'custom_monthly_fee' => 'decimal:2',
            'current_balance' => 'decimal:2',
            'credit_balance' => 'decimal:2',
            'exempt_from_auto_disconnection' => 'boolean',
            'promise_to_pay_until' => 'date',
        ];
    }
}
