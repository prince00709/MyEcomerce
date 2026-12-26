<div lang="{{ \App\Services\BackendMessages::locale() === 'sa' ? 'ar' : (\App\Services\BackendMessages::locale() === 'bd' ? 'bn' : 'en') }}" dir="{{ \App\Services\BackendMessages::locale() === 'sa' ? 'rtl' : 'ltr' }}" style="direction: {{ \App\Services\BackendMessages::locale() === 'sa' ? 'rtl' : 'ltr' }}; text-align: {{ \App\Services\BackendMessages::locale() === 'sa' ? 'right' : 'left' }};">
<p>{{ \App\Services\BackendMessages::translate('Hi! An account has been created on').' '.env('APP_NAME') }}</p>
<p>{{ \App\Services\BackendMessages::translate('Your Email is') }}: {{ $email }}</p>
<p>{{ \App\Services\BackendMessages::translate('Your Password is') }}: {{ $password }}</p>
<a class="btn btn-primary btn-md" href="{{ env('APP_URL') }}">{{ \App\Services\BackendMessages::translate('Go to the website') }}</a>
</div>
