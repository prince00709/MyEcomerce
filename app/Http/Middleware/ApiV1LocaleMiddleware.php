<?php

namespace App\Http\Middleware;

use App\Models\Currency;
use App\Models\Language;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\App;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Session;

class ApiV1LocaleMiddleware
{
    public function handle(Request $request, Closure $next)
    {
        $languages = Cache::remember('api_v1_active_languages', 600, function () {
            return Language::where('status', 1)->get()->keyBy('code');
        });

        $defaultLang = \App\Services\Localization::defaultLanguage();
        $requestedLang = $request->header('X-App-Language')
            ?: $request->header('App-Language')
            ?: $request->query('lang')
            ?: $request->cookie('sg_locale')
            ?: Session::get('locale')
            ?: $defaultLang;

        $requestedLang = \App\Services\Localization::normalize($requestedLang);

        if (!$languages->has($requestedLang)) {
            $requestedLang = $languages->has($defaultLang)
                ? $defaultLang
                : ($languages->has('en') ? 'en' : ($languages->keys()->first() ?: 'en'));
        }

        App::setLocale($requestedLang);
        Session::put('locale', $requestedLang);

        $requestedCurrency = $request->header('X-App-Currency') ?: $request->query('currency');
        if ($requestedCurrency) {
            $currency = Cache::remember('api_v1_currency_' . strtoupper($requestedCurrency), 600, function () use ($requestedCurrency) {
                return Currency::where('code', strtoupper($requestedCurrency))->where('status', 1)->first();
            });
            if ($currency) {
                Session::put('currency_code', $currency->code);
                Session::put('currency_symbol', $currency->symbol);
                Session::put('currency_exchange_rate', $currency->exchange_rate);
            }
        }

        return $next($request);
    }
}
