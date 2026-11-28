<?php

namespace App\Http\Requests\Settings;

use App\Enums\MikrotikProtocol;
use App\Models\MikrotikRouter;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SaveMikrotikRouterRequest extends FormRequest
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
        $isUpdating = $this->route('mikrotikRouter') instanceof MikrotikRouter;

        return [
            'name' => ['required', 'string', 'max:120'],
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
                $isUpdating ? 'nullable' : 'required',
                'string',
                'max:500',
            ],
            'verify_ssl' => ['required', 'boolean'],
            'timeout_seconds' => ['required', 'integer', 'between:1,30'],
            'is_active' => ['required', 'boolean'],
            'is_default' => ['required', 'boolean'],
            'location' => ['nullable', 'string', 'max:255'],
            'disconnection_profile_name' => ['nullable', 'string', 'max:120'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ];
    }

    /**
     * Return validated attributes ready for creating or updating a MikrotikRouter.
     *
     * @return array<string, mixed>
     */
    public function routerAttributes(): array
    {
        /** @var array<string, mixed> $validated */
        $validated = $this->validated();

        $attributes = [
            'name' => (string) $validated['name'],
            'host' => trim((string) $validated['host']),
            'protocol' => (string) $validated['protocol'],
            'port' => (int) $validated['port'],
            'username' => trim((string) $validated['username']),
            'verify_ssl' => filter_var($validated['verify_ssl'], FILTER_VALIDATE_BOOLEAN),
            'timeout_seconds' => (int) $validated['timeout_seconds'],
            'is_active' => filter_var($validated['is_active'], FILTER_VALIDATE_BOOLEAN),
            'is_default' => filter_var($validated['is_default'], FILTER_VALIDATE_BOOLEAN),
            'location' => isset($validated['location']) && $validated['location'] !== ''
                ? (string) $validated['location']
                : null,
            'disconnection_profile_name' => isset($validated['disconnection_profile_name']) && trim((string) $validated['disconnection_profile_name']) !== ''
                ? trim((string) $validated['disconnection_profile_name'])
                : null,
            'notes' => isset($validated['notes']) && $validated['notes'] !== ''
                ? (string) $validated['notes']
                : null,
        ];

        if (isset($validated['password']) && is_string($validated['password']) && $validated['password'] !== '') {
            $attributes['password'] = $validated['password'];
        }

        return $attributes;
    }
}
