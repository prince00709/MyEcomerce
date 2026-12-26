<?php

namespace App\Http\Middleware;

use Closure;
use App;

class AppLanguage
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
        // Check header request and determine localizaton
        if($request->hasHeader('App-Language')){
            $locale = $request->header('App-Language');
        }
        elseif(\default_language() != null){
            $locale = \default_language();
        }
        else{
            $locale = 'en';
        }
    

        // set laravel localization
        App::setLocale(\App\Services\Localization::normalize($locale) ?: \default_language());

        // continue request
        return $next($request);
    }
}
