<div lang="{{ \App\Services\BackendMessages::locale() === 'sa' ? 'ar' : (\App\Services\BackendMessages::locale() === 'bd' ? 'bn' : 'en') }}" dir="{{ \App\Services\BackendMessages::locale() === 'sa' ? 'rtl' : 'ltr' }}" style="direction: {{ \App\Services\BackendMessages::locale() === 'sa' ? 'rtl' : 'ltr' }}; text-align: {{ \App\Services\BackendMessages::locale() === 'sa' ? 'right' : 'left' }};">
<p style="margin-bottom: 2rem !important;">{!! $content !!}</p>
<p style="margin-bottom: 2rem !important;">
    <strong>{{ \App\Services\BackendMessages::translate('Name') }}:</strong> {{ $name }}<br>
    <strong>{{ \App\Services\BackendMessages::translate('Email') }}:</strong> {{ $email }}
    @if ($phone != null)
    <br>
    <strong>{{ \App\Services\BackendMessages::translate('Phone') }}:</strong> {{ $phone }}
    @endif
</p>
<a href="{{ env('APP_URL') }}">{{ \App\Services\BackendMessages::translate('Go to the website') }}</a>

</div>
