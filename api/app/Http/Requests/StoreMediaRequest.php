<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreMediaRequest extends FormRequest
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
            'title' => ['required', 'string', 'max:255', Rule::unique('media', 'title')],
            'type' => ['required', 'string', 'in:anime,manga,drama,light_novel'],
            'genres' => ['required', 'array', 'min:1'],
            'genres.*' => ['string', 'max:50', 'distinct'],
            'status' => ['required', 'string', 'max:50'],
            'release_year' => ['required', 'integer', 'min:1900', 'max:'.(now()->year + 1)],
            'episodes' => ['nullable', 'integer', 'min:1', 'max:10000'],
            'studio' => ['nullable', 'string', 'max:255'],
            'score' => ['nullable', 'numeric', 'between:0,10'],
            'synopsis' => ['nullable', 'string'],
            'poster_url' => ['nullable', 'string', 'max:2048'],
            'cover' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:4096'],
        ];
    }
}
