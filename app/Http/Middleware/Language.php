<?php

namespace App\Http\Middleware;

use App;
use Config;
use Closure;
use Session;
use Carbon\Carbon;

class Language
{
    /**
     * Handle an incoming request.
     *
     * @param  \Illuminate\Http\Request  $request
     * @param  \Closure  $next
     * @return mixed
     */
    public function handle($request, Closure $next)
    {
        $locale = $request->query('lang') ?: $request->cookie('sg_locale') ?: Session::get('locale') ?: \default_language();
        $locale = \App\Services\Localization::normalize($locale) ?: \default_language();

        App::setLocale($locale);
        $request->session()->put('locale', $locale);

        $langcode = match ($locale) {
            'sa' => 'ar',
            'bd' => 'bn',
            default => $locale,
        };
        Carbon::setLocale($langcode);

        return $next($request);
    }
}
