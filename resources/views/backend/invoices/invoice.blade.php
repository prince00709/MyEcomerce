@php
    $invoiceLanguage = \App\Services\BackendMessages::locale();
    $invoiceHtmlLang = ['bd' => 'bn', 'sa' => 'ar'][$invoiceLanguage] ?? $invoiceLanguage;
    if (in_array($invoiceLanguage, ['en', 'bd', 'sa'], true)) {
        $direction = $invoiceLanguage === 'sa' ? 'rtl' : 'ltr';
        $text_align = $direction === 'rtl' ? 'right' : 'left';
        $not_text_align = $direction === 'rtl' ? 'left' : 'right';
    }
    if ($invoiceLanguage === 'bd') {
        $font_family = "'Hind Siliguri','freeserif'";
    } elseif ($invoiceLanguage === 'sa') {
        $font_family = "'xbriyaz','Baloo Bhaijaan 2','sans-serif'";
    }
    $invoiceFontCss = str_contains((string) ($font_family ?? ''), "'")
        ? $font_family
        : "'" . ($font_family ?? 'Roboto') . "'";
    $invoiceText = fn ($text) => \App\Services\BackendMessages::translate((string) $text, $invoiceLanguage);
@endphp
<html lang="{{ $invoiceHtmlLang }}" dir="{{ $direction }}">
<head>
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{  $invoiceText('INVOICE') }}</title>
    <meta http-equiv="Content-Type" content="text/html; charset=utf-8"/>
    <meta charset="UTF-8">
	<style media="all">
        @page {
			margin: 0;
			padding:0;
		}
		body{
			font-size: 0.875rem;
            font-family: <?php echo $invoiceFontCss ?>;
            font-weight: normal;
            direction: <?php echo  $direction ?>;
            text-align: <?php echo  $text_align ?>;
			padding:0;
			margin:0; 
		}
		.gry-color *,
		.gry-color{
			color:#000;
		}
		table{
			width: 100%;
		}
		table th{
			font-weight: normal;
		}
		table.padding th{
			padding: .25rem .7rem;
		}
		table.padding td{
			padding: .25rem .7rem;
		}
		table.sm-padding td{
			padding: .1rem .7rem;
		}
		.border-bottom td,
		.border-bottom th{
			border-bottom:1px solid #eceff4;
		}
		.text-left{
			text-align:<?php echo  $text_align ?>;
		}
		.text-right{
			text-align:<?php echo  $not_text_align ?>;
		}
	</style>
</head>
<body>
	<div>

		@php
			$logo = get_setting('header_logo');
		@endphp

		<div style="background: #eceff4;padding: 1rem;">
			<table>
				<tr>
					<td>
						@if($logo != null)
							<img src="{{ uploaded_asset($logo) }}" height="30" style="display:inline-block;">
						@else
							<img src="{{ static_asset('assets/img/logo.png') }}" height="30" style="display:inline-block;">
						@endif
					</td>
					<td style="font-size: 1.5rem;" class="text-right strong">{{  $invoiceText('INVOICE') }}</td>
				</tr>
			</table>
			<table>
				<tr>
					<td style="font-size: 1rem;" class="strong">{{ get_setting('site_name') }}</td>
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
				<tr>
					<td class="gry-color small"></td>
					<td class="text-right small">
                        <span class="gry-color small">
                            {{  $invoiceText('Payment method') }}:
                        </span> 
                        <span class="strong">
                            {{ $invoiceText(ucfirst(str_replace('_', ' ', $order->payment_type))) }}
                        </span>
                    </td>
				</tr>
				@php
					$paymentDetails = json_decode($order->payment_details, true);
					$shippingFeePaid = isset($paymentDetails['shipping_fee_paid']) && $paymentDetails['shipping_fee_paid'];
					$shippingFeePaymentDetails = $paymentDetails['shipping_fee_payment_details'] ?? null;
				@endphp
				@if ($shippingFeePaid && $shippingFeePaymentDetails)
					<tr>
						<td class="gry-color small"></td>
						<td class="text-right small">
							<span class="gry-color small">
								{{ $invoiceText('Shipping Fee Payment') }}:
							</span>
							<span class="strong" style="color: #28a745;">
								{{ $invoiceText('Paid via bKash') }}
							</span>
						</td>
					</tr>
					@php
						$bkashDetails = is_string($shippingFeePaymentDetails) ? json_decode($shippingFeePaymentDetails, true) : $shippingFeePaymentDetails;
						$trxId = $bkashDetails['trxID'] ?? $bkashDetails['transactionID'] ?? null;
					@endphp
					@if($trxId)
						<tr>
							<td class="gry-color small"></td>
							<td class="text-right small">
								<span class="gry-color small">
									{{ $invoiceText('Transaction ID') }}:
								</span>
								<span class="strong">
									{{ $trxId }}
								</span>
							</td>
						</tr>
					@endif
				@endif
			</table>

		</div>

		<div style="padding: 1rem;padding-bottom: 0">
            <table>
				@php
					$shipping_address_raw = $order->shipping_address;
					if (is_string($shipping_address_raw)) {
						$shipping_address = json_decode($shipping_address_raw, true);
					} else {
						$shipping_address = is_array($shipping_address_raw) ? $shipping_address_raw : (array) $shipping_address_raw;
					}
					if (!is_array($shipping_address)) {
						$shipping_address = [];
					}
				@endphp
				<tr><td class="strong small gry-color">{{ $invoiceText('Bill to') }}:</td></tr>
				<tr><td class="strong">{{ $shipping_address['name'] ?? '' }}</td></tr>
				<tr><td class="gry-color small">{{ ($shipping_address['address'] ?? '') }}, {{ ($shipping_address['city'] ?? '') }},  @if(isset($shipping_address['state'])) {{ $shipping_address['state'] }} - @endif {{ ($shipping_address['postal_code'] ?? '') }}, {{ ($shipping_address['country'] ?? '') }}</td></tr>
				<tr><td class="gry-color small">{{ $invoiceText('Email') }}: {{ $shipping_address['email'] ?? ($order->user->email ?? '') }}</td></tr>
				<tr><td class="gry-color small">{{ $invoiceText('Phone') }}: {{ $shipping_address['phone'] ?? '' }}</td></tr>
			</table>
		</div>

	    <div style="padding: 1rem;">
			<table class="padding text-left small border-bottom">
				<thead>
	                <tr class="gry-color" style="background: #eceff4;">
	                    <th width="35%" class="text-left">{{ $invoiceText('Product Name') }}</th>
						<th width="15%" class="text-left">{{ $invoiceText('Delivery Type') }}</th>
	                    <th width="10%" class="text-left">{{ $invoiceText('Qty') }}</th>
	                    <th width="15%" class="text-left">{{ $invoiceText('Unit Price') }}</th>
	                    <th width="10%" class="text-left">{{ $invoiceText('Tax') }}</th>
	                    <th width="15%" class="text-right">{{ $invoiceText('Total') }}</th>
	                </tr>
				</thead>
				<tbody class="strong">
	                @foreach ($order->orderDetails as $key => $orderDetail)
		                @if ($orderDetail->product != null)
							<tr class="">
								<td>
                                    {{ $orderDetail->product->name }} 
                                    @if($orderDetail->variation != null) ({{ $orderDetail->variation }}) @endif
                                    <br>
                                    <small>
                                        @php
                                            $product_stock = json_decode($orderDetail->product->stocks->first(), true);
                                        @endphp
                                        {{$invoiceText('SKU')}}: {{ $product_stock['sku'] ?? 'N/A' }}
                                    </small>
                                </td>
								<td>
									@if ($order->shipping_type != null && $order->shipping_type == 'home_delivery')
										{{ $invoiceText('Home Delivery') }}
									@elseif ($order->shipping_type == 'pickup_point')
										@if ($order->pickup_point != null)
											{{ $order->pickup_point->getTranslation('name') }} ({{ $invoiceText('Pickip Point') }})
										@else
                                            {{ $invoiceText('Pickup Point') }}
										@endif
									@elseif ($order->shipping_type == 'carrier')
										@if ($order->carrier != null)
											{{ $order->carrier->name }} ({{ $invoiceText('Carrier') }})
											<br>
											{{ $invoiceText('Transit Time').' - '.$order->carrier->transit_time }}
										@else
											{{ $invoiceText('Carrier') }}
										@endif
									@endif
								</td>
								<td class="">{{ $orderDetail->quantity }}</td>
								<td class="currency">{{ format_order_price($order, $orderDetail->price/$orderDetail->quantity) }}</td>
								<td class="currency">{{ format_order_price($order, $orderDetail->tax/$orderDetail->quantity) }}</td>
			                    <td class="text-right currency">{{ format_order_price($order, $orderDetail->price+$orderDetail->tax) }}</td>
							</tr>
		                @endif
					@endforeach
	            </tbody>
			</table>
		</div>

	    <div style="padding:0 1.5rem;">
	        <table class="text-right sm-padding small strong">
	        	<thead>
	        		<tr>
	        			<th width="60%"></th>
	        			<th width="40%"></th>
	        		</tr>
	        	</thead>
		        <tbody>
			        <tr>
			            <td class="text-left">
                            @php
                                $removedXML = '<?xml version="1.0" encoding="UTF-8"?>';
                            @endphp
                            {!! str_replace($removedXML,"", QrCode::size(100)->generate($order->code)) !!}
			            </td>
			            <td>
					        <table class="text-right sm-padding small strong">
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
							            <th class="gry-color text-left">{{ $invoiceText('Coupon Discount') }}</th>
							            <td class="currency">{{ format_order_price($order, $order->coupon_discount) }}</td>
							        </tr>
							        <tr>
							            <th class="text-left strong">{{ $invoiceText('Grand Total') }}</th>
							            <td class="currency">{{ format_order_price($order, $order->grand_total) }}</td>
							        </tr>
							        @php
							        	$paymentDetails = json_decode($order->payment_details, true);
							        	$shippingFeePaid = isset($paymentDetails['shipping_fee_paid']) && $paymentDetails['shipping_fee_paid'];
							        	$shippingFeePaymentDetails = $paymentDetails['shipping_fee_payment_details'] ?? null;
							        @endphp
							        @if ($shippingFeePaid && $shippingFeePaymentDetails)
							        	@php
							        		$bkashDetails = is_string($shippingFeePaymentDetails) ? json_decode($shippingFeePaymentDetails, true) : $shippingFeePaymentDetails;
							        		$trxId = $bkashDetails['trxID'] ?? $bkashDetails['transactionID'] ?? null;
							        		$amount = $bkashDetails['amount'] ?? null;
							        	@endphp
							        	<tr class="border-top" style="border-top: 1px solid #eceff4;">
							        		<td colspan="2" class="text-left" style="padding-top: 0.5rem;">
							        			<small class="gry-color" style="font-size: 0.75rem;">
							        				<strong>{{ $invoiceText('Note') }}:</strong> 
							        				{{ $invoiceText('Shipping fee has been paid via bKash') }}
							        				@if($trxId)
							        					({{ $invoiceText('Transaction ID') }}: {{ $trxId }})
							        				@endif
							        				@if($amount)
							        					- {{ $invoiceText('Amount') }}: {{ single_price($amount) }}
							        				@endif
							        			</small>
							        		</td>
							        	</tr>
							        @endif
						        </tbody>
						    </table>
			            </td>
			        </tr>
		        </tbody>
		    </table>
	    </div>

	</div>
</body>
</html>
