@php
    $invoiceLanguage = \App\Services\BackendMessages::locale();
    $invoiceHtmlLang = ['bd' => 'bn', 'sa' => 'ar'][$invoiceLanguage] ?? $invoiceLanguage;
    $invoiceDirection = $invoiceLanguage === 'sa' ? 'rtl' : 'ltr';
    $invoiceText = fn ($text) => \App\Services\BackendMessages::translate((string) $text, $invoiceLanguage);
@endphp
<html lang="{{ $invoiceHtmlLang }}" dir="{{ $invoiceDirection }}">
<head>
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{ $invoiceText('INVOICE') }}</title>
    <meta http-equiv="Content-Type" content="text/html;"/>
    <meta charset="UTF-8">
	<style media="all">
		@font-face {
            font-family: 'Roboto';
            src: url("{{ static_asset('fonts/Roboto-Regular.ttf') }}") format("truetype");
            font-weight: normal;
            font-style: normal;
        }
        *{
            margin: 0;
            padding: 0;
            line-height: 1.3;
            font-family: 'Roboto';
            color: #333542;
        }
		body{
			font-size: .875rem;
		}
		.gry-color *,
		.gry-color{
			color:#878f9c;
		}
		table{
			width: 100%;
		}
		table th{
			font-weight: normal;
		}
		table.padding th{
			padding: .5rem .7rem;
		}
		table.padding td{
			padding: .7rem;
		}
		table.sm-padding td{
			padding: .2rem .7rem;
		}
		.border-bottom td,
		.border-bottom th{
			border-bottom:1px solid #eceff4;
		}
		.text-left{
			text-align:left;
		}
		.text-right{
			text-align:right;
		}
		.small{
			font-size: .85rem;
		}
		.currency{

		}
        @if($invoiceLanguage === 'bd')
        * {
            font-family: 'Hind Siliguri', 'Noto Sans Bengali', 'Roboto', sans-serif;
        }
        @elseif($invoiceLanguage === 'sa')
        * {
            font-family: 'xbriyaz', 'Baloo Bhaijaan 2', 'Tahoma', 'Arial', sans-serif;
        }
        body, table, td, th, div {
            direction: rtl;
        }
        .text-left {
            text-align: right;
        }
        .text-right {
            text-align: left;
        }
        @endif
	</style>
</head>
<body dir="{{ $invoiceDirection }}">
	<div>
		@php
			$logo = get_setting('header_logo');
		@endphp
		<div style="background: #eceff4;padding: 1.5rem;">
			<table>
				<tr>
					<td>
						@if($logo != null)
							<img loading="lazy"  src="{{ uploaded_asset($logo) }}" height="40" style="display:inline-block;">
						@else
							<img loading="lazy"  src="{{ static_asset('assets/img/logo.png') }}" height="40" style="display:inline-block;">
						@endif
					</td>
				</tr>
			</table>
			<table>
				<tr>
					<td style="font-size: 1.2rem;" class="strong">{{ get_setting('site_name') }}</td>
					<td class="text-right"></td>
				</tr>
				<tr>
					<td class="gry-color small">{{ get_setting('contact_address') }}</td>
					<td class="text-right"></td>
				</tr>
				<tr>
					<td class="gry-color small">{{  $invoiceText('Email') }}: {{ get_setting('contact_email') }}</td>
					<td class="text-right small"><span class="gry-color small">{{  $invoiceText('Order ID') }}:</span> <span class="strong">{{ $order->code }}</span></td>
				</tr>
				<tr>
					<td class="gry-color small">{{  $invoiceText('Phone') }}: {{ get_setting('contact_phone') }}</td>
					<td class="text-right small"><span class="gry-color small">{{  $invoiceText('Order Date') }}:</span> <span class=" strong">{{ date('d-m-Y', $order->date) }}</span></td>
				</tr>
			</table>

		</div>

		<div style="padding: 1.5rem;padding-bottom: 0">
            <table>
				@php
					$shipping_address = json_decode($order->shipping_address);
				@endphp
				<tr><td class="strong small gry-color">{{ $invoiceText('Bill to') }}:</td></tr>
				<tr><td class="strong">{{ $shipping_address->name }}</td></tr>
				<tr><td class="gry-color small">{{ $shipping_address->address }}, {{ $shipping_address->city }}, {{ $shipping_address->country }}</td></tr>
				<tr><td class="gry-color small">{{ $invoiceText('Email') }}: {{ $shipping_address->email }}</td></tr>
				<tr><td class="gry-color small">{{ $invoiceText('Phone') }}: {{ $shipping_address->phone }}</td></tr>
			</table>
		</div>

	    <div style="padding: 1.5rem;">
			<table class="padding text-left small border-bottom">
				<thead>
	                <tr class="gry-color" style="background: #eceff4;">
	                    <th width="35%">{{ $invoiceText('Product Name') }}</th>
						<th width="15%">{{ $invoiceText('Delivery Type') }}</th>
	                    <th width="10%">{{ $invoiceText('Qty') }}</th>
	                    <th width="15%">{{ $invoiceText('Unit Price') }}</th>
	                    <th width="10%">{{ $invoiceText('Tax') }}</th>
	                    <th width="15%" class="text-right">{{ $invoiceText('Total') }}</th>
	                </tr>
				</thead>
				<tbody class="strong">
	                @foreach ($order->orderDetails as $key => $orderDetail)
		                @if ($orderDetail->product != null)
							<tr class="">
								<td>{{ $orderDetail->product->getTranslation('name') }} @if($orderDetail->variation != null) ({{ $orderDetail->variation }}) @endif</td>
								<td>
									@if ($order->shipping_type != null && $order->shipping_type == 'home_delivery')
										{{ $invoiceText('Home Delivery') }}
									@elseif ($order->shipping_type == 'pickup_point')
										@if ($order->pickup_point != null)
											{{ $order->pickup_point->getTranslation('name') }} ({{ $invoiceText('Pickip Point') }})
										@endif
									@endif
								</td>
								<td class="gry-color">{{ $orderDetail->quantity }}</td>
								<td class="gry-color currency">{{ format_order_price($order, $orderDetail->price/$orderDetail->quantity) }}</td>
								<td class="gry-color currency">{{ format_order_price($order, $orderDetail->tax/$orderDetail->quantity) }}</td>
			                    <td class="text-right currency">{{ format_order_price($order, $orderDetail->price+$orderDetail->tax) }}</td>
							</tr>
		                @endif
					@endforeach
	            </tbody>
			</table>
		</div>

	    <div style="padding:0 1.5rem;">
	        <table style="width: 40%;{{ $invoiceDirection === 'rtl' ? 'margin-right:auto;' : 'margin-left:auto;' }}" class="text-right sm-padding small strong">
		        <tbody>
			        <tr>
			            <th class="gry-color text-left">{{ $invoiceText('Sub Total') }}</th>
			            <td class="currency">{{ format_order_price($order, $order->orderDetails->sum('price')) }}</td>
			        </tr>
			        <tr>
			            <th class="gry-color text-left">{{ $invoiceText('Shipping Cost') }}</th>
			            <td class="currency">{{ format_order_price($order, $order->orderDetails->sum('shipping_cost')) }}</td>
			        </tr>
			        <tr class="border-bottom">
			            <th class="gry-color text-left">{{ $order->tax_label ?: $invoiceText('Total Tax') }}@if($order->tax_mode === 'inclusive') ({{ $invoiceText('Included') }})@endif</th>
			            <td class="currency">{{ format_order_price($order, $order->orderDetails->sum('tax')) }}</td>
@php $taxRows = json_decode((string) ($order->tax_breakdown ?? ''), true); @endphp
@if(is_array($taxRows))
@foreach($taxRows as $taxRow)
<tr>
<th class="gry-color text-left">{{ $taxRow['name'] ?? '' }} ({{ $taxRow['rate'] ?? 0 }}{{ ($taxRow['type'] ?? 'percent') === 'percent' ? '%' : '' }}){{ ($taxRow['mode'] ?? '') === 'inclusive' ? ' (' . $invoiceText('Included') . ')' : '' }}</th>
<td class="currency">{{ format_order_price($order, (float) ($taxRow['amount'] ?? 0)) }}</td>
</tr>
@endforeach
@endif
@if(!empty($order->tax_bin))
<tr>
<th class="gry-color text-left">{{ $order->tax_label ?: 'VAT' }} BIN</th>
<td class="currency">{{ $order->tax_bin }}</td>
</tr>
@endif
			        </tr>
                    <tr class="border-bottom">
			            <th class="gry-color text-left">{{ $invoiceText('Coupon') }}</th>
			            <td class="currency">{{ format_order_price($order, $order->coupon_discount) }}</td>
			        </tr>
			        <tr>
			            <th class="text-left strong">{{ $invoiceText('Grand Total') }}</th>
			            <td class="currency">{{ format_order_price($order, $order->grand_total) }}</td>
			        </tr>
		        </tbody>
		    </table>
	    </div>

	</div>
</body>
</html>
