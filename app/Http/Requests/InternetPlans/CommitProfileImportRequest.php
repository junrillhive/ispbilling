<?php

namespace App\Http\Requests\InternetPlans;

use App\Enums\InternetPlanCategory;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class CommitProfileImportRequest extends FormRequest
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
            'mikrotik_router_id' => ['required', 'integer', 'exists:mikrotik_routers,id'],
            'scope' => ['required', 'string', Rule::in(['router', 'global'])],
            'profiles' => ['present', 'array'],
            'profiles.*.mikrotik_profile_id' => ['nullable', 'string', 'max:64'],
            'profiles.*.mikrotik_profile_name' => ['required', 'string', 'max:120'],
            'profiles.*.name' => ['required', 'string', 'max:120'],
            'profiles.*.category' => ['required', 'string', Rule::enum(InternetPlanCategory::class)],
            'profiles.*.monthly_price' => ['required', 'numeric', 'min:0', 'max:1000000'],
            'profiles.*.download_mbps' => ['nullable', 'integer', 'min:0', 'max:100000'],
            'profiles.*.upload_mbps' => ['nullable', 'integer', 'min:0', 'max:100000'],
            'profiles.*.rate_limit' => ['nullable', 'string', 'max:191'],
            'profiles.*.is_public' => ['required', 'boolean'],
            'profiles.*.import' => ['required', 'boolean'],
        ];
    }
}
