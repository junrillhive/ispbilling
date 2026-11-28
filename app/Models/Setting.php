<?php

namespace App\Models;

use Database\Factories\SettingFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Crypt;

/**
 * @property int $id
 * @property int|null $tenant_id
 * @property int|null $router_id
 * @property string $scope_key
 * @property string $group
 * @property string $key
 * @property string|null $value
 * @property bool $is_encrypted
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Fillable([
    'tenant_id',
    'router_id',
    'scope_key',
    'group',
    'key',
    'value',
    'is_encrypted',
])]
class Setting extends Model
{
    /** @use HasFactory<SettingFactory> */
    use HasFactory;

    /**
     * Build the deterministic uniqueness key across optional tenant and router scopes.
     */
    public static function buildScopeKey(
        string $group,
        string $key,
        ?int $tenantId = null,
        ?int $routerId = null,
    ): string {
        return sprintf(
            't:%s|r:%s|%s.%s',
            $tenantId ?? 'global',
            $routerId ?? 'all',
            $group,
            $key,
        );
    }

    /**
     * Encode a setting value for storage, encrypting when requested.
     */
    public static function encodeValue(mixed $value, bool $isEncrypted = false): ?string
    {
        if ($value === null) {
            return null;
        }

        $encoded = json_encode($value, JSON_THROW_ON_ERROR | JSON_PRESERVE_ZERO_FRACTION);

        if ($isEncrypted) {
            return Crypt::encryptString($encoded);
        }

        return $encoded;
    }

    /**
     * Decode the stored setting value, decrypting if marked encrypted.
     */
    public function decodedValue(): mixed
    {
        if ($this->value === null) {
            return null;
        }

        $payload = $this->is_encrypted
            ? Crypt::decryptString($this->value)
            : $this->value;

        return json_decode($payload, true, 512, JSON_THROW_ON_ERROR);
    }

    /**
     * Scope a query to a specific tenant and router context.
     *
     * @param  Builder<self>  $query
     * @return Builder<self>
     */
    public function scopeForContext(
        Builder $query,
        ?int $tenantId = null,
        ?int $routerId = null,
    ): Builder {
        return $query
            ->where('tenant_id', $tenantId)
            ->where('router_id', $routerId);
    }

    /**
     * Automatically compute scope_key before saving when omitted.
     */
    protected static function booted(): void
    {
        static::saving(function (self $setting): void {
            $setting->scope_key = self::buildScopeKey(
                group: $setting->group,
                key: $setting->key,
                tenantId: $setting->tenant_id,
                routerId: $setting->router_id,
            );
        });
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
            'router_id' => 'integer',
            'is_encrypted' => 'boolean',
        ];
    }
}
