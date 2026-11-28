<?php

namespace App\Http\Requests\Subscribers;

use App\Enums\SettingsTab;
use App\Enums\SubscriberBillingType;
use App\Enums\SubscriberStatus;
use App\Models\Subscriber;
use App\Services\SettingsManager;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Rule;

class SaveSubscriberRequest extends FormRequest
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
        /** @var Subscriber|null $existing */
        $existing = $this->route('subscriber');
        $routerId = $this->integer('mikrotik_router_id');
        $status = (string) $this->input('status', SubscriberStatus::Active->value);
        $billingType = (string) $this->input('billing_type', SubscriberBillingType::Paid->value);

        $isOnboardedStatus = in_array($status, [
            SubscriberStatus::Active->value,
            SubscriberStatus::Suspended->value,
        ], true);
        $isPaid = $billingType === SubscriberBillingType::Paid->value;

        $subscriberSettings = app(SettingsManager::class)->all()[SettingsTab::Subscribers->value] ?? [];
        $requirePhone = (bool) ($subscriberSettings['require_phone_number'] ?? true);
        $requireGps = (bool) ($subscriberSettings['require_gps_coordinates'] ?? false);

        $passwordRequired = $existing === null || ($existing->pppoe_password === null || $existing->pppoe_password === '');

        return [
            'mikrotik_router_id' => ['required', 'integer', 'exists:mikrotik_routers,id'],
            'internet_plan_id' => [
                $isOnboardedStatus ? 'required' : 'nullable',
                'integer',
                'exists:internet_plans,id',
            ],
            'status' => ['required', 'string', Rule::enum(SubscriberStatus::class)],
            'billing_type' => ['required', 'string', Rule::enum(SubscriberBillingType::class)],

            'pppoe_username' => [
                'required',
                'string',
                'max:120',
                Rule::unique('subscribers', 'pppoe_username')
                    ->where(static fn ($query) => $query
                        ->where('mikrotik_router_id', $routerId)
                        ->whereNull('deleted_at'))
                    ->ignore($existing?->id),
            ],
            'pppoe_password' => [
                $passwordRequired && $status !== SubscriberStatus::Ignored->value ? 'required' : 'nullable',
                'string',
                'max:191',
            ],
            'static_remote_address' => ['nullable', 'ip', 'max:64'],

            'full_name' => [
                $isOnboardedStatus ? 'required' : 'nullable',
                'string',
                'max:160',
            ],
            'phone' => [
                $isOnboardedStatus && $isPaid && $requirePhone ? 'required' : 'nullable',
                'string',
                'max:40',
            ],
            'email' => ['nullable', 'email', 'max:191'],
            'messenger_link' => ['nullable', 'string', 'max:255'],

            'street_purok' => ['nullable', 'string', 'max:191'],
            'barangay' => ['nullable', 'string', 'max:120'],
            'city_municipality' => ['nullable', 'string', 'max:120'],
            'latitude' => [
                $isOnboardedStatus && $isPaid && $requireGps ? 'required' : 'nullable',
                'numeric',
                'between:-90,90',
            ],
            'longitude' => [
                $isOnboardedStatus && $isPaid && $requireGps ? 'required' : 'nullable',
                'numeric',
                'between:-180,180',
            ],
            'landmark' => ['nullable', 'string', 'max:255'],
            'notes' => ['nullable', 'string', 'max:2000'],

            'installation_date' => ['nullable', 'date'],
            'billing_day' => [
                $isOnboardedStatus && $isPaid ? 'required' : 'nullable',
                'integer',
                'between:1,31',
            ],
            'custom_monthly_fee' => ['nullable', 'numeric', 'min:0', 'max:1000000'],

            'onu_serial' => ['nullable', 'string', 'max:120'],
            'mac_address' => ['nullable', 'string', 'max:64'],
            'nap_box_code' => ['nullable', 'string', 'max:64'],
            'nap_port' => ['nullable', 'string', 'max:32'],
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
            'pppoe_username.unique' => 'This PPPoE username already exists on the selected MikroTik router.',
            'internet_plan_id.required' => 'Please select an Internet Plan before activating this subscriber.',
            'full_name.required' => 'Customer full name is required to onboard or activate a subscriber.',
            'phone.required' => 'Mobile / phone number is required by your Subscriber Settings.',
            'latitude.required' => 'GPS latitude is required by your Subscriber Settings.',
            'longitude.required' => 'GPS longitude is required by your Subscriber Settings.',
        ];
    }

    /**
     * Return normalized model attributes ready for persistence.
     *
     * @return array<string, mixed>
     */
    public function subscriberAttributes(): array
    {
        /** @var array<string, mixed> $validated */
        $validated = $this->validated();

        $attributes = [
            'mikrotik_router_id' => (int) $validated['mikrotik_router_id'],
            'internet_plan_id' => isset($validated['internet_plan_id']) && $validated['internet_plan_id'] !== ''
                ? (int) $validated['internet_plan_id']
                : null,
            'status' => (string) $validated['status'],
            'billing_type' => (string) $validated['billing_type'],
            'pppoe_username' => trim((string) $validated['pppoe_username']),
            'static_remote_address' => $this->nullableTrimmed($validated['static_remote_address'] ?? null),
            'full_name' => $this->nullableTrimmed($validated['full_name'] ?? null),
            'phone' => $this->nullableTrimmed($validated['phone'] ?? null),
            'email' => $this->nullableTrimmed($validated['email'] ?? null),
            'messenger_link' => $this->nullableTrimmed($validated['messenger_link'] ?? null),
            'street_purok' => $this->nullableTrimmed($validated['street_purok'] ?? null),
            'barangay' => $this->nullableTrimmed($validated['barangay'] ?? null),
            'city_municipality' => $this->nullableTrimmed($validated['city_municipality'] ?? null),
            'latitude' => isset($validated['latitude']) && $validated['latitude'] !== ''
                ? (float) $validated['latitude']
                : null,
            'longitude' => isset($validated['longitude']) && $validated['longitude'] !== ''
                ? (float) $validated['longitude']
                : null,
            'landmark' => $this->nullableTrimmed($validated['landmark'] ?? null),
            'notes' => $this->nullableTrimmed($validated['notes'] ?? null),
            'installation_date' => $this->nullableTrimmed($validated['installation_date'] ?? null),
            'billing_day' => isset($validated['billing_day']) && $validated['billing_day'] !== ''
                ? (int) $validated['billing_day']
                : null,
            'custom_monthly_fee' => isset($validated['custom_monthly_fee']) && $validated['custom_monthly_fee'] !== ''
                ? (float) $validated['custom_monthly_fee']
                : null,
            'onu_serial' => $this->nullableTrimmed($validated['onu_serial'] ?? null),
            'mac_address' => $this->nullableTrimmed($validated['mac_address'] ?? null),
            'nap_box_code' => $this->nullableTrimmed($validated['nap_box_code'] ?? null),
            'nap_port' => $this->nullableTrimmed($validated['nap_port'] ?? null),
        ];

        if (isset($validated['pppoe_password']) && is_string($validated['pppoe_password']) && $validated['pppoe_password'] !== '') {
            $attributes['pppoe_password'] = $validated['pppoe_password'];
        }

        if ($attributes['billing_type'] === SubscriberBillingType::Complimentary->value) {
            $attributes['custom_monthly_fee'] = null;
        }

        return $attributes;
    }

    /**
     * Auto-derive `billing_day` from `installation_date` (or current day) when onboarding a paid subscriber.
     */
    protected function prepareForValidation(): void
    {
        $status = (string) $this->input('status', SubscriberStatus::Active->value);
        $billingType = (string) $this->input('billing_type', SubscriberBillingType::Paid->value);
        $billingDay = $this->input('billing_day');

        $isOnboardedStatus = in_array($status, [
            SubscriberStatus::Active->value,
            SubscriberStatus::Suspended->value,
        ], true);

        if ($isOnboardedStatus && $billingType === SubscriberBillingType::Paid->value && ($billingDay === null || $billingDay === '')) {
            $installDate = $this->input('installation_date');

            try {
                $derivedDay = is_string($installDate) && trim($installDate) !== ''
                    ? Carbon::parse($installDate)->day
                    : now()->day;
            } catch (\Throwable) {
                $derivedDay = now()->day;
            }

            $this->merge([
                'billing_day' => $derivedDay,
            ]);
        }
    }

    /**
     * Trim a scalar value and convert empty strings to null.
     */
    private function nullableTrimmed(mixed $value): ?string
    {
        if (! is_string($value)) {
            return null;
        }

        $trimmed = trim($value);

        return $trimmed !== '' ? $trimmed : null;
    }
}
