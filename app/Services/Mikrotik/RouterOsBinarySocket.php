<?php

namespace App\Services\Mikrotik;

use App\Exceptions\MikrotikConnectionException;

class RouterOsBinarySocket
{
    /**
     * Encode a single RouterOS API word with its variable-length prefix.
     */
    public static function encodeWord(string $word): string
    {
        $length = strlen($word);

        if ($length < 0x80) {
            $prefix = chr($length);
        } elseif ($length < 0x4000) {
            $prefix = pack('n', $length | 0x8000);
        } elseif ($length < 0x200000) {
            $encoded = $length | 0xC00000;
            $prefix = chr(($encoded >> 16) & 0xFF)
                .chr(($encoded >> 8) & 0xFF)
                .chr($encoded & 0xFF);
        } elseif ($length < 0x10000000) {
            $prefix = pack('N', $length | 0xE0000000);
        } else {
            $prefix = "\xF0".pack('N', $length);
        }

        return $prefix.$word;
    }

    /**
     * Encode a full RouterOS API sentence (terminated with an empty word).
     *
     * @param  list<string>  $words
     */
    public static function encodeSentence(array $words): string
    {
        $payload = '';

        foreach ($words as $word) {
            $payload .= self::encodeWord($word);
        }

        return $payload."\x00";
    }

    /**
     * Read one complete sentence (array of words until empty word) from a stream resource.
     *
     * @param  resource  $stream
     * @return list<string>
     */
    public static function readSentence($stream): array
    {
        $words = [];

        while (true) {
            $length = self::readWordLength($stream);

            if ($length === 0) {
                break;
            }

            $words[] = self::readBytes($stream, $length);
        }

        return $words;
    }

    /**
     * Open a RouterOS binary API or API-SSL session, authenticate, run commands, and close cleanly.
     *
     * @param  list<array{command: string, params?: array<string, scalar>}>  $commands
     * @return list<list<array<string, string>>>
     */
    public function runBatch(
        string $host,
        int $port,
        string $username,
        string $password,
        bool $useSsl,
        bool $verifySsl,
        int $timeoutSeconds,
        array $commands,
    ): array {
        $stream = $this->openStream($host, $port, $useSsl, $verifySsl, $timeoutSeconds);

        try {
            $this->authenticate($stream, $username, $password);

            $results = [];

            foreach ($commands as $entry) {
                $results[] = $this->sendCommand(
                    $stream,
                    $entry['command'],
                    $entry['params'] ?? [],
                );
            }

            return $results;
        } finally {
            @fwrite($stream, self::encodeSentence(['/quit']));
            @fclose($stream);
        }
    }

    /**
     * Authenticate an open RouterOS stream using post-v6.43 login with pre-v6.43 challenge fallback.
     *
     * @param  resource  $stream
     */
    public function authenticate($stream, string $username, string $password): void
    {
        $this->writeSentence($stream, [
            '/login',
            '=name='.$username,
            '=password='.$password,
        ]);

        $reply = $this->readReply($stream);

        if (isset($reply['done']['ret']) && $reply['done']['ret'] !== '') {
            $challengeBinary = @hex2bin($reply['done']['ret']);

            if ($challengeBinary === false) {
                throw new MikrotikConnectionException('Invalid challenge returned by RouterOS login.');
            }

            $digest = md5("\x00".$password.$challengeBinary);

            $this->writeSentence($stream, [
                '/login',
                '=name='.$username,
                '=response=00'.$digest,
            ]);

            $this->readReply($stream);
        }
    }

    /**
     * Send a single RouterOS command over an authenticated stream and return `!re` items.
     *
     * @param  resource  $stream
     * @param  array<string, scalar>  $params
     * @return list<array<string, string>>
     */
    public function sendCommand($stream, string $command, array $params = []): array
    {
        $words = [$command];

        foreach ($params as $key => $value) {
            if (str_starts_with($key, '?') || str_starts_with($key, '=')) {
                $words[] = $key.'='.(string) $value;
            } else {
                $words[] = '='.$key.'='.(string) $value;
            }
        }

        $this->writeSentence($stream, $words);

        return $this->readReply($stream)['records'];
    }

    /**
     * Read exact byte count from stream or throw on timeout / EOF.
     *
     * @param  resource  $stream
     */
    private static function readBytes($stream, int $length): string
    {
        $buffer = '';

        while (strlen($buffer) < $length) {
            $remaining = $length - strlen($buffer);

            if ($remaining <= 0) {
                break;
            }

            $chunk = @fread($stream, $remaining);

            if ($chunk === false || $chunk === '') {
                $meta = stream_get_meta_data($stream);

                if (! empty($meta['timed_out'])) {
                    throw new MikrotikConnectionException(
                        'Timed out while waiting for RouterOS API response. Verify that the port forwards to the RouterOS API service (8728/8729) and not WinBox (8291).',
                    );
                }

                throw new MikrotikConnectionException('Connection closed unexpectedly by MikroTik router.');
            }

            $buffer .= $chunk;
        }

        return $buffer;
    }

    /**
     * Decode the variable-length prefix of the next RouterOS API word.
     *
     * @param  resource  $stream
     */
    private static function readWordLength($stream): int
    {
        $b0 = ord(self::readBytes($stream, 1));

        if (($b0 & 0x80) === 0x00) {
            return $b0;
        }

        if (($b0 & 0xC0) === 0x80) {
            $b1 = ord(self::readBytes($stream, 1));

            return (($b0 & ~0xC0) << 8) + $b1;
        }

        if (($b0 & 0xE0) === 0xC0) {
            $bytes = self::readBytes($stream, 2);

            return (($b0 & ~0xE0) << 16) + (ord($bytes[0]) << 8) + ord($bytes[1]);
        }

        if (($b0 & 0xF0) === 0xE0) {
            $bytes = self::readBytes($stream, 3);

            return (($b0 & ~0xF0) << 24)
                + (ord($bytes[0]) << 16)
                + (ord($bytes[1]) << 8)
                + ord($bytes[2]);
        }

        /** @var array{1: int} $unpacked */
        $unpacked = unpack('N', self::readBytes($stream, 4));

        return $unpacked[1];
    }

    /**
     * Open the TCP or TLS socket to the MikroTik router.
     *
     * @return resource
     */
    private function openStream(
        string $host,
        int $port,
        bool $useSsl,
        bool $verifySsl,
        int $timeoutSeconds,
    ) {
        $formattedHost = str_contains($host, ':') && ! str_starts_with($host, '[')
            ? '['.$host.']'
            : $host;

        $scheme = $useSsl ? 'tls' : 'tcp';
        $remote = sprintf('%s://%s:%d', $scheme, $formattedHost, $port);

        $contextOptions = [];

        if ($useSsl) {
            $contextOptions['ssl'] = [
                'verify_peer' => $verifySsl,
                'verify_peer_name' => $verifySsl,
                'allow_self_signed' => ! $verifySsl,
            ];
        }

        $context = stream_context_create($contextOptions);
        $errorCode = 0;
        $errorMessage = '';

        $stream = @stream_socket_client(
            $remote,
            $errorCode,
            $errorMessage,
            $timeoutSeconds,
            STREAM_CLIENT_CONNECT,
            $context,
        );

        if ($stream === false) {
            $detail = $errorMessage !== '' ? $errorMessage : 'Unable to reach host';

            throw new MikrotikConnectionException(
                sprintf('Could not connect to %s:%d (%s).', $host, $port, $detail),
            );
        }

        stream_set_timeout($stream, $timeoutSeconds);

        return $stream;
    }

    /**
     * Write an encoded sentence to the socket stream.
     *
     * @param  resource  $stream
     * @param  list<string>  $words
     */
    private function writeSentence($stream, array $words): void
    {
        $encoded = self::encodeSentence($words);
        $written = @fwrite($stream, $encoded);

        if ($written === false || $written < strlen($encoded)) {
            throw new MikrotikConnectionException('Failed to send command to MikroTik router.');
        }
    }

    /**
     * Read sentences until `!done` or `!fatal`, collecting `!re` records and throwing on `!trap`.
     *
     * @param  resource  $stream
     * @return array{records: list<array<string, string>>, done: array<string, string>}
     */
    private function readReply($stream): array
    {
        $records = [];
        $doneAttributes = [];
        $trapMessage = null;

        while (true) {
            $sentence = self::readSentence($stream);

            if ($sentence === []) {
                continue;
            }

            $type = array_shift($sentence);
            $attributes = $this->parseAttributes($sentence);

            if ($type === '!re') {
                $records[] = $attributes;
            } elseif ($type === '!trap') {
                $trapMessage = $attributes['message'] ?? 'RouterOS command failed.';
            } elseif ($type === '!fatal') {
                $reason = $attributes['message'] ?? ($sentence[0] ?? 'Fatal RouterOS API error.');

                throw new MikrotikConnectionException('RouterOS fatal error: '.$reason);
            } elseif ($type === '!done') {
                $doneAttributes = $attributes;

                break;
            }
        }

        if ($trapMessage !== null) {
            throw new MikrotikConnectionException('RouterOS error: '.$trapMessage);
        }

        return [
            'records' => $records,
            'done' => $doneAttributes,
        ];
    }

    /**
     * Parse `=key=value` attribute words into an associative array.
     *
     * @param  list<string>  $words
     * @return array<string, string>
     */
    private function parseAttributes(array $words): array
    {
        $parsed = [];

        foreach ($words as $word) {
            if (! str_starts_with($word, '=')) {
                continue;
            }

            $trimmed = substr($word, 1);
            $separatorPosition = strpos($trimmed, '=');

            if ($separatorPosition === false) {
                $parsed[$trimmed] = '';
            } else {
                $key = substr($trimmed, 0, $separatorPosition);
                $value = substr($trimmed, $separatorPosition + 1);
                $parsed[$key] = $value;
            }
        }

        return $parsed;
    }
}
