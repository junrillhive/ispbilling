<?php

namespace App\Http\Requests\InternetPlans;

use App\Models\InternetPlan;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class DeleteInternetPlanRequest extends FormRequest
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
        /** @var InternetPlan|null $plan */
        $plan = $this->route('internetPlan');

        return [
            'reassign_to_plan_id' => [
                'nullable',
                'integer',
                'exists:internet_plans,id',
                Rule::notIn([$plan?->id]),
            ],
            'delete_from_router' => ['sometimes', 'boolean'],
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
            'reassign_to_plan_id.not_in' => 'Choose a different Internet Plan to reassign subscribers to.',
        ];
    }
}
