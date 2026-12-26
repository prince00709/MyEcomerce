<div lang="{{ \App\Services\BackendMessages::locale() === 'sa' ? 'ar' : (\App\Services\BackendMessages::locale() === 'bd' ? 'bn' : 'en') }}" dir="{{ \App\Services\BackendMessages::locale() === 'sa' ? 'rtl' : 'ltr' }}" style="direction: {{ \App\Services\BackendMessages::locale() === 'sa' ? 'rtl' : 'ltr' }}; text-align: {{ \App\Services\BackendMessages::locale() === 'sa' ? 'right' : 'left' }};">
<h1>{{ \App\Services\BackendMessages::translate('Message') }}</h1>
<p>{{ $content }}</p>
<p><b>{{ \App\Services\BackendMessages::translate('Sender') }}:</b>{{ $sender }}</p>
<p><b>{{ \App\Services\BackendMessages::translate('Message') }}:</b>{{ $details }}</p>
<a class="btn btn-primary btn-md" href="{{ $link }}">{{ \App\Services\BackendMessages::translate('See Details') }}</a>

</div>
