<?php

namespace App\Models;

use App\Enums\MikrotikProtocol;
use Database\Factories\MikrotikRouterFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property int|null $tenant_id
 * @property string $name
 * @property string $host
 * @property MikrotikProtocol $protocol
 * @property int $port
 * @property string $username
 * @property string $password
 * @property bool $verify_ssl
 * @property int $timeout_seconds
 * @property bool $is_active
 * @property bool $is_default
 * @property string|null $location
 * @property string|null $disconnection_profile_name
 * @property string|null $notes
 * @property string $last_status
 * @property Carbon|null $last_connected_at
 * @property string|null $last_error
 * @property string|null $router_identity
 * @property string|null $routeros_version
 * @property string|null $board_name
 * @property string|null $uptime
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Fillable([
    'tenant_id',
    'name',
    'host',
    'protocol',
    'port',
    'username',
    'password',
    'verify_ssl',
    'timeout_seconds',
    'is_active',
    'is_default',
    'location',
    'disconnection_profile_name',
    'notes',
    'last_status',
    'last_connected_at',
    'last_error',
    'router_identity',
    'routeros_version',
    'board_name',
    'uptime',
])]
#[Hidden(['password'])]
class MikrotikRouter extends Model
{
    /** @use HasFactory<MikrotikRouterFactory> */
    use HasFactory;

    /**
     * Get subscribers provisioned on this router.
     *
     * @return HasMany<Subscriber, $this>
     */
    public function subscribers(): HasMany
    {
        return $this->hasMany(Subscriber::class, 'mikrotik_router_id');
    }

    /**
     * Get internet plans scoped to this router.
     *
     * @return HasMany<InternetPlan, $this>
     */
    public function internetPlans(): HasMany
    {
        return $this->hasMany(InternetPlan::class, 'mikrotik_router_id');
    }

    /**
     * Split a raw host input (e.g. "remote.example.com:31937" or "[2001:db8::1]:8728")
     * into a clean host and an extracted port when a port suffix is present.
     *
     * @return array{host: string, port: int|null}
     */
    public static function splitHostAndPort(string $rawHost, ?int $fallbackPort = null): array
    {
        $trimmed = trim($rawHost);
        $strippedScheme = preg_replace('/^(?:https?|tcp|tls):\/\//i', '', $trimmed) ?? $trimmed;
        $cleaned = rtrim($strippedScheme, '/');

        if (preg_match('/^\[([^\]]+)\]:(\d{1,5})$/', $cleaned, $matches) === 1) {
            return [
                'host' => $matches[1],
                'port' => (int) $matches[2],
            ];
        }

        if (preg_match('/^([^:\[\]\s]+):(\d{1,5})$/', $cleaned, $matches) === 1) {
            return [
                'host' => $matches[1],
                'port' => (int) $matches[2],
            ];
        }

        if (preg_match('/^\[([^\]]+)\]$/', $cleaned, $matches) === 1) {
            return [
                'host' => $matches[1],
                'port' => $fallbackPort,
            ];
        }

        return [
            'host' => $cleaned,
            'port' => $fallbackPort,
        ];
    }

    /**
     * Format the router for safe Inertia serialization (without exposing raw credentials).
     *
     * @return array{
     *     id: int,
     *     name: string,
     *     host: string,
     *     protocol: string,
     *     protocol_badge: string,
     *     port: int,
     *     username: string,
     *     has_password: bool,
     *     verify_ssl: bool,
     *     timeout_seconds: int,
     *     is_active: bool,
     *     is_default: bool,
     *     location: string,
     *     disconnection_profile_name: string,
     *     notes: string,
     *     last_status: string,
     *     last_connected_at: string|null,
     *     last_error: string|null,
     *     router_identity: string|null,
     *     routeros_version: string|null,
     *     board_name: string|null,
     *     uptime: string|null
     * }
     */
    public function toClientArray(): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'host' => $this->host,
            'protocol' => $this->protocol->value,
            'protocol_badge' => $this->protocol->badge(),
            'port' => $this->port,
            'username' => $this->username,
            'has_password' => $this->password !== '',
            'verify_ssl' => $this->verify_ssl,
            'timeout_seconds' => $this->timeout_seconds,
            'is_active' => $this->is_active,
            'is_default' => $this->is_default,
            'location' => $this->location ?? '',
            'disconnection_profile_name' => $this->disconnection_profile_name ?? '',
            'notes' => $this->notes ?? '',
            'last_status' => $this->last_status,
            'last_connected_at' => $this->last_connected_at?->toIso8601String(),
            'last_error' => $this->last_error,
            'router_identity' => $this->router_identity,
            'routeros_version' => $this->routeros_version,
            'board_name' => $this->board_name,
            'uptime' => $this->uptime,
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
            'protocol' => MikrotikProtocol::class,
            'port' => 'integer',
            'password' => 'encrypted',
            'verify_ssl' => 'boolean',
            'timeout_seconds' => 'integer',
            'is_active' => 'boolean',
            'is_default' => 'boolean',
            'last_connected_at' => 'datetime',
        ];
    }
}
