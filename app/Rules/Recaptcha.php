<?php

namespace App\Rules;

use Illuminate\Contracts\Validation\Rule;
use Illuminate\Support\Facades\Http;

class Recaptcha implements Rule
{
    /**
     * Create a new rule instance.
     *
     * @return void
     */
    public function __construct()
    {
        //
    }

    /**
     * Determine if the validation rule passes.
     *
     * @param  string  $attribute
     * @param  mixed  $value
     * @return bool
     */
    public function passes($attribute, $value)
    {
        $secret = '';
        if (function_exists('get_setting')) {
            try {
                $secret = trim((string) get_setting('RECAPTCHA_SECRET_KEY', ''));
            } catch (\Throwable $e) {
                $secret = '';
            }
        }
        if ($secret === '') {
            $secret = (string) env('RECAPTCHA_SECRET_KEY', '');
        }
        if ($secret === '' || !is_string($value) || trim($value) === '') {
            return false;
        }
        $data = array(
            'secret' => $secret,
            'response' => $value
        );

        try {
            $response = Http::asForm()->post('https://www.google.com/recaptcha/api/siteverify', $data);

            $recaptchaData = $response->json();
            if (!($recaptchaData['success'] ?? false)) {
                return false;
            }
            // reCAPTCHA v2 responses have no score; v3 responses must meet the threshold.
            if (!array_key_exists('score', $recaptchaData)) {
                return true;
            }
            return (float) $recaptchaData['score'] >= (float) env('RECAPTCHA_SCORE_THRESHOLD', 0.5);
        } catch (\Exception $e) {
            return false;
        }
    }

    /**
     * Get the validation error message.
     *
     * @return string
     */
    public function message()
    {
        return (translate('Verification failed. Please try again.'));
    }
}
