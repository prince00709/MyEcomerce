<div lang="{{ \App\Services\BackendMessages::locale() === 'sa' ? 'ar' : (\App\Services\BackendMessages::locale() === 'bd' ? 'bn' : 'en') }}" dir="{{ \App\Services\BackendMessages::locale() === 'sa' ? 'rtl' : 'ltr' }}" style="direction: {{ \App\Services\BackendMessages::locale() === 'sa' ? 'rtl' : 'ltr' }}; text-align: {{ \App\Services\BackendMessages::locale() === 'sa' ? 'right' : 'left' }};">
@php
	echo $array['content'];
@endphp
</div>
