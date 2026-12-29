<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateMediaRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'title' => [
                'sometimes',
                'required',
                'string',
                'max:255',
                Rule::unique('media', 'title')->ignore($this->route('media')),
            ],
            'type' => ['sometimes', 'required', 'string', 'in:anime,manga,drama,light_novel'],
            'genres' => ['sometimes', 'required', 'array', 'min:1'],
            'genres.*' => ['string', 'max:50', 'distinct'],
            'status' => ['sometimes', 'required', 'string', 'max:50'],
            'release_year' => ['sometimes', 'required', 'integer', 'min:1900', 'max:'.(now()->year + 1)],
            'episodes' => ['sometimes', 'nullable', 'integer', 'min:1', 'max:10000'],
            'studio' => ['sometimes', 'nullable', 'string', 'max:255'],
            'score' => ['sometimes', 'nullable', 'numeric', 'between:0,10'],
            'synopsis' => ['sometimes', 'nullable', 'string'],
            'poster_url' => ['sometimes', 'nullable', 'string', 'max:2048'],
            'cover' => ['sometimes', 'nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:4096'],
        ];
    }
}
