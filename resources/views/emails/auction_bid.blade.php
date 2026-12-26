<div lang="{{ \App\Services\BackendMessages::locale() === 'sa' ? 'ar' : (\App\Services\BackendMessages::locale() === 'bd' ? 'bn' : 'en') }}" dir="{{ \App\Services\BackendMessages::locale() === 'sa' ? 'rtl' : 'ltr' }}" style="direction: {{ \App\Services\BackendMessages::locale() === 'sa' ? 'rtl' : 'ltr' }}; text-align: {{ \App\Services\BackendMessages::locale() === 'sa' ? 'right' : 'left' }};">
<p>{{ \App\Services\BackendMessages::translate($content) }}</p>
<a class="btn btn-primary btn-md" href="{{ $link }}">{{ \App\Services\BackendMessages::translate('Change Bid') }}</a>
</div>
