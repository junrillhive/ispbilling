<?php

namespace App\Http\Requests\Subscribers;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class CommitMikrotikImportRequest extends FormRequest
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
            'profiles' => ['present', 'array'],
            'profiles.*.mikrotik_profile_name' => ['required', 'string', 'max:120'],
            'profiles.*.name' => ['required', 'string', 'max:120'],
            'profiles.*.monthly_price' => ['required', 'numeric', 'min:0', 'max:1000000'],
            'profiles.*.download_mbps' => ['nullable', 'integer', 'min:0', 'max:100000'],
            'profiles.*.upload_mbps' => ['nullable', 'integer', 'min:0', 'max:100000'],
            'profiles.*.rate_limit' => ['nullable', 'string', 'max:191'],
            'profiles.*.import' => ['required', 'boolean'],

            'secrets' => ['present', 'array'],
            'secrets.*.pppoe_username' => ['required', 'string', 'max:120'],
            'secrets.*.pppoe_password' => ['nullable', 'string', 'max:191'],
            'secrets.*.profile_name' => ['required', 'string', 'max:120'],
            'secrets.*.mikrotik_secret_id' => ['nullable', 'string', 'max:64'],
            'secrets.*.remote_address' => ['nullable', 'string', 'max:64'],
            'secrets.*.caller_id' => ['nullable', 'string', 'max:64'],
            'secrets.*.comment' => ['nullable', 'string', 'max:1000'],
            'secrets.*.full_name' => ['nullable', 'string', 'max:160'],
            'secrets.*.phone' => ['nullable', 'string', 'max:40'],
            'secrets.*.action' => [
                'required',
                'string',
                Rule::in(['waiting_list', 'complimentary', 'ignore', 'skip']),
            ],
        ];
    }
}
