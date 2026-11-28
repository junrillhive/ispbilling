<?php

namespace App\Http\Requests\InternetPlans;

use App\Enums\InternetPlanCategory;
use App\Models\InternetPlan;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SaveInternetPlanRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        /** @var InternetPlan|null $existing */
        $existing = $this->route('internetPlan');
        $routerId = $this->input('mikrotik_router_id');
        $normalizedRouterId = $routerId !== null && $routerId !== '' && $routerId !== 'global'
            ? (int) $routerId
            : null;

        return [
            'mikrotik_router_id' => ['nullable', 'integer', 'exists:mikrotik_routers,id'],
            'name' => ['required', 'string', 'max:120'],
            'code' => ['nullable', 'string', 'max:64'],
            'category' => ['required', 'string', Rule::enum(InternetPlanCategory::class)],
            'mikrotik_profile_name' => [
                'required',
                'string',
                'max:120',
                Rule::unique('internet_plans', 'mikrotik_profile_name')
                    ->where(static function ($query) use ($normalizedRouterId): void {
                        if ($normalizedRouterId === null) {
                            $query->whereNull('mikrotik_router_id');
                        } else {
                            $query->where('mikrotik_router_id', $normalizedRouterId);
                        }
                    })
                    ->ignore($existing?->id),
            ],
            'download_mbps' => ['nullable', 'integer', 'min:1', 'max:100000'],
            'upload_mbps' => ['nullable', 'integer', 'min:1', 'max:100000'],
            'rate_limit' => ['nullable', 'string', 'max:191'],
            'monthly_price' => ['required', 'numeric', 'min:0', 'max:1000000'],
            'billing_cycle' => ['required', 'string', Rule::in(['monthly', 'quarterly', 'semi_annual', 'annual'])],
            'is_active' => ['required', 'boolean'],
            'is_public' => ['required', 'boolean'],
            'kick_active_sessions' => ['sometimes', 'boolean'],
        ];
    }

    /**
     * Get custom validation messages.
     *
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'mikrotik_profile_name.unique' => 'Another Internet Plan already uses this MikroTik PPP profile name in the same router scope.',
        ];
    }

    /**
     * Return normalized model attributes ready for persistence.
     *
     * @return array<string, mixed>
     */
    public function planAttributes(): array
    {
        /** @var array<string, mixed> $validated */
        $validated = $this->validated();

        $profileName = trim((string) $validated['mikrotik_profile_name']);
        $code = isset($validated['code']) && trim((string) $validated['code']) !== ''
            ? strtoupper(trim((string) $validated['code']))
            : strtoupper(preg_replace('/[^A-Za-z0-9]+/', '-', $profileName) ?? $profileName);

        $download = isset($validated['download_mbps']) && $validated['download_mbps'] !== ''
            ? (int) $validated['download_mbps']
            : null;
        $upload = isset($validated['upload_mbps']) && $validated['upload_mbps'] !== ''
            ? (int) $validated['upload_mbps']
            : null;

        $customRateLimit = isset($validated['rate_limit']) && trim((string) $validated['rate_limit']) !== ''
            ? trim((string) $validated['rate_limit'])
            : null;

        if ($customRateLimit === null && $upload !== null && $download !== null) {
            $customRateLimit = sprintf('%dM/%dM', $upload, $download);
        }

        $isActive = filter_var($validated['is_active'], FILTER_VALIDATE_BOOLEAN);
        $isPublic = $isActive && filter_var($validated['is_public'], FILTER_VALIDATE_BOOLEAN);

        return [
            'mikrotik_router_id' => isset($validated['mikrotik_router_id']) && $validated['mikrotik_router_id'] !== ''
                ? (int) $validated['mikrotik_router_id']
                : null,
            'name' => trim((string) $validated['name']),
            'code' => mb_substr($code, 0, 64),
            'category' => (string) $validated['category'],
            'mikrotik_profile_name' => $profileName,
            'download_mbps' => $download,
            'upload_mbps' => $upload,
            'rate_limit' => $customRateLimit,
            'monthly_price' => (float) $validated['monthly_price'],
            'billing_cycle' => (string) $validated['billing_cycle'],
            'is_active' => $isActive,
            'is_public' => $isPublic,
        ];
    }

    /**
     * Normalize `global` router selector to null before validation.
     */
    protected function prepareForValidation(): void
    {
        if ($this->input('mikrotik_router_id') === 'global' || $this->input('mikrotik_router_id') === '') {
            $this->merge(['mikrotik_router_id' => null]);
        }
    }
}
