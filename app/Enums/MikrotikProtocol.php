<?php

namespace App\Enums;

enum MikrotikProtocol: string
{
    case Api = 'api';
    case ApiSsl = 'api_ssl';
    case RestHttps = 'rest_https';
    case RestHttp = 'rest_http';

    /**
     * Get the human-readable label for the protocol.
     */
    public function label(): string
    {
        return match ($this) {
            self::Api => 'RouterOS API (TCP)',
            self::ApiSsl => 'RouterOS API-SSL (TLS)',
            self::RestHttps => 'RouterOS v7 REST (HTTPS)',
            self::RestHttp => 'RouterOS v7 REST (HTTP)',
        };
    }

    /**
     * Get the short badge label for the protocol.
     */
    public function badge(): string
    {
        return match ($this) {
            self::Api => 'API',
            self::ApiSsl => 'API-SSL',
            self::RestHttps => 'REST HTTPS',
            self::RestHttp => 'REST HTTP',
        };
    }

    /**
     * Get the standard default port for this protocol.
     */
    public function defaultPort(): int
    {
        return match ($this) {
            self::Api => 8728,
            self::ApiSsl => 8729,
            self::RestHttps => 443,
            self::RestHttp => 80,
        };
    }

    /**
     * Determine whether this protocol uses TLS/SSL transport.
     */
    public function usesSsl(): bool
    {
        return match ($this) {
            self::ApiSsl, self::RestHttps => true,
            self::Api, self::RestHttp => false,
        };
    }

    /**
     * Determine whether this protocol uses RouterOS v7 HTTP REST transport.
     */
    public function isRest(): bool
    {
        return match ($this) {
            self::RestHttps, self::RestHttp => true,
            self::Api, self::ApiSsl => false,
        };
    }

    /**
     * Return protocol metadata formatted for Inertia frontend controls.
     *
     * @return list<array{value: string, label: string, badge: string, defaultPort: int, usesSsl: bool}>
     */
    public static function options(): array
    {
        return array_map(
            static fn (self $protocol): array => [
                'value' => $protocol->value,
                'label' => $protocol->label(),
                'badge' => $protocol->badge(),
                'defaultPort' => $protocol->defaultPort(),
                'usesSsl' => $protocol->usesSsl(),
            ],
            self::cases(),
        );
    }
}
