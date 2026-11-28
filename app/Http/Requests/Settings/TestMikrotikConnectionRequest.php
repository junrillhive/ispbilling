<?php

namespace App\Http\Requests\Settings;

use App\Enums\MikrotikProtocol;
use App\Models\MikrotikRouter;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class TestMikrotikConnectionRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    /**
     * Normalize `host:port` values pasted into the host input before validation.
     */
    protected function prepareForValidation(): void
    {
        $rawHost = $this->input('host');

        if (! is_string($rawHost) || trim($rawHost) === '') {
            return;
        }

        $fallbackPort = is_numeric($this->input('port')) ? (int) $this->input('port') : null;
        $parsed = MikrotikRouter::splitHostAndPort($rawHost, $fallbackPort);

        $merge = ['host' => $parsed['host']];

        if ($parsed['port'] !== null) {
            $merge['port'] = $parsed['port'];
        }

        $this->merge($merge);
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'router_id' => ['nullable', 'integer', 'exists:mikrotik_routers,id'],
            'host' => [
                'required',
                'string',
                'max:255',
                'regex:/^[A-Za-z0-9.\-:_\[\]]+$/',
            ],
            'protocol' => ['required', 'string', Rule::enum(MikrotikProtocol::class)],
            'port' => ['required', 'integer', 'between:1,65535'],
            'username' => ['required', 'string', 'max:120'],
            'password' => [
                Rule::requiredIf(fn (): bool => ! $this->filled('router_id')),
                'nullable',
                'string',
                'max:500',
            ],
            'verify_ssl' => ['required', 'boolean'],
            'timeout_seconds' => ['required', 'integer', 'between:1,30'],
        ];
    }
}
