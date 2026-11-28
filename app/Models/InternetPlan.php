<?php

namespace App\Models;

use App\Enums\InternetPlanCategory;
use App\Enums\SubscriberSyncStatus;
use Database\Factories\InternetPlanFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property int|null $tenant_id
 * @property int|null $mikrotik_router_id
 * @property string $name
 * @property string|null $code
 * @property InternetPlanCategory $category
 * @property string $mikrotik_profile_name
 * @property string|null $mikrotik_profile_id
 * @property int|null $download_mbps
 * @property int|null $upload_mbps
 * @property string|null $rate_limit
 * @property string $monthly_price
 * @property string $billing_cycle
 * @property bool $is_active
 * @property bool $is_public
 * @property SubscriberSyncStatus $sync_status
 * @property Carbon|null $last_synced_at
 * @property string|null $last_sync_error
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property-read int|null $subscribers_count
 * @property-read int|null $active_subscribers_count
 */
#[Fillable([
    'tenant_id',
    'mikrotik_router_id',
    'name',
    'code',
    'category',
    'mikrotik_profile_name',
    'mikrotik_profile_id',
    'download_mbps',
    'upload_mbps',
    'rate_limit',
    'monthly_price',
    'billing_cycle',
    'is_active',
    'is_public',
    'sync_status',
    'last_synced_at',
    'last_sync_error',
])]
class InternetPlan extends Model
{
    /** @use HasFactory<InternetPlanFactory> */
    use HasFactory;

    /**
     * Get the optional router this plan is scoped to (null = Global / All Active Routers).
     *
     * @return BelongsTo<MikrotikRouter, $this>
     */
    public function router(): BelongsTo
    {
        return $this->belongsTo(MikrotikRouter::class, 'mikrotik_router_id');
    }

    /**
     * Get subscribers assigned to this internet plan.
     *
     * @return HasMany<Subscriber, $this>
     */
    public function subscribers(): HasMany
    {
        return $this->hasMany(Subscriber::class);
    }

    /**
     * Resolve the effective RouterOS `rate-limit` expression (rx/tx = upload/download).
     */
    public function resolvedRateLimit(): ?string
    {
        if ($this->rate_limit !== null && trim($this->rate_limit) !== '') {
            return trim($this->rate_limit);
        }

        if ($this->upload_mbps !== null && $this->download_mbps !== null) {
            return sprintf('%dM/%dM', $this->upload_mbps, $this->download_mbps);
        }

        return null;
    }

    /**
     * Format the internet plan for Inertia serialization.
     *
     * @return array<string, mixed>
     */
    public function toClientArray(): array
    {
        $category = $this->category;
        $syncStatus = $this->sync_status;

        return [
            'id' => $this->id,
            'mikrotik_router_id' => $this->mikrotik_router_id,
            'router' => $this->relationLoaded('router') && $this->router !== null ? [
                'id' => $this->router->id,
                'name' => $this->router->name,
                'host' => $this->router->host,
            ] : null,
            'name' => $this->name,
            'code' => $this->code,
            'category' => $category->value,
            'category_label' => $category->label(),
            'mikrotik_profile_name' => $this->mikrotik_profile_name,
            'mikrotik_profile_id' => $this->mikrotik_profile_id,
            'download_mbps' => $this->download_mbps,
            'upload_mbps' => $this->upload_mbps,
            'rate_limit' => $this->rate_limit,
            'resolved_rate_limit' => $this->resolvedRateLimit(),
            'monthly_price' => (float) $this->monthly_price,
            'billing_cycle' => $this->billing_cycle,
            'is_active' => $this->is_active,
            'is_public' => $this->is_public,
            'sync_status' => $syncStatus->value,
            'sync_status_label' => $syncStatus->label(),
            'last_synced_at' => $this->last_synced_at?->toIso8601String(),
            'last_sync_error' => $this->last_sync_error,
            'subscribers_count' => $this->subscribers_count ?? 0,
            'active_subscribers_count' => $this->active_subscribers_count ?? 0,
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
            'category' => InternetPlanCategory::class,
            'download_mbps' => 'integer',
            'upload_mbps' => 'integer',
            'monthly_price' => 'decimal:2',
            'is_active' => 'boolean',
            'is_public' => 'boolean',
            'sync_status' => SubscriberSyncStatus::class,
            'last_synced_at' => 'datetime',
        ];
    }
}
