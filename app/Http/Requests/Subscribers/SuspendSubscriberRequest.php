<?php

namespace App\Http\Requests\Subscribers;

use App\Enums\SuspensionMode;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SuspendSubscriberRequest extends FormRequest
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
        return [
            'suspension_mode' => ['required', 'string', Rule::enum(SuspensionMode::class)],
            'suspended_profile_name' => [
                'nullable',
                'string',
                'max:120',
                Rule::requiredIf(fn (): bool => $this->input('suspension_mode') === SuspensionMode::SwitchProfile->value),
            ],
            'suspended_reason' => ['nullable', 'string', 'max:255'],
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
            'suspended_profile_name.required' => 'Enter the MikroTik suspended/expired PPP profile name (e.g. expired).',
        ];
    }
}
