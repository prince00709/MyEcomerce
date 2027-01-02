<?php

use App\Http\Controllers\Api\V1\EmailVerificationController;
use App\Http\Controllers\Api\V1\HeadlessStatusController;
use App\Http\Controllers\Api\V1\MediaDownloadController;
use App\Http\Controllers\Api\V1\SocialAuthController;
use App\Http\Controllers\InvoiceController;
use App\Http\Controllers\Payment\AamarpayController;
use App\Http\Controllers\Payment\AuthorizenetController;
use App\Http\Controllers\Payment\BkashController;
use App\Http\Controllers\Payment\InstamojoController;
use App\Http\Controllers\Payment\IyzicoController;
use App\Http\Controllers\Payment\MercadopagoController;
use App\Http\Controllers\Payment\NagadController;
use App\Http\Controllers\Payment\NgeniusController;
use App\Http\Controllers\Payment\PayhereController;
use App\Http\Controllers\Payment\PaykuController;
use App\Http\Controllers\Payment\PaymobController;
use App\Http\Controllers\Payment\PaypalController;
use App\Http\Controllers\Payment\PaystackController;
use App\Http\Controllers\Payment\RazorpayController;
use App\Http\Controllers\Payment\SslcommerzController;
use App\Http\Controllers\Payment\StripeController;
use App\Http\Controllers\Payment\TapController;
use App\Http\Controllers\Payment\VoguepayController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| ecomerceNext Headless Laravel Backend Web Routes
|--------------------------------------------------------------------------
| All storefront, customer, seller, and admin UI routes are served by the
| Next.js frontend. Only server-side downloads, OAuth callbacks, payment
| webhooks, and headless API health endpoints are registered here.
*/

Route::get('/', [HeadlessStatusController::class, 'status'])->name('headless.status');

Route::get('/refresh-csrf', [HeadlessStatusController::class, 'refreshCsrf'])->name('csrf.refresh');

// Server-side PDF Order Invoice (temporary signed URL required) & Attachment Downloads
Route::get('/invoice/{order_id}', [InvoiceController::class, 'invoice_download'])
    ->whereNumber('order_id')
    ->middleware(['signed', 'throttle:60,1'])
    ->name('invoice.download');
Route::get('/aiz-uploader/download/{id}', [MediaDownloadController::class, 'download'])->name('download_attachment');

// Social OAuth & Email Verification Callbacks (Independent V1 Controllers)
Route::controller(SocialAuthController::class)->group(function () {
    Route::get('/social-login/redirect/{provider}', 'redirectToProvider')->name('social.login');
    Route::get('/social-login/{provider}/callback', 'handleProviderCallback')->name('social.callback');
    Route::post('/apple-callback', 'handleAppleCallback');
});

Route::controller(EmailVerificationController::class)->group(function () {
    Route::get('/email/resend', 'resend')->middleware('throttle:6,1')->name('verification.resend');
    Route::get('/verification-confirmation/{code}', 'confirm')->middleware('throttle:10,1')->name('email.verification.confirmation');
});

// Legacy Blade Payment Gateway Webhooks & Return Callbacks (isolated via ENABLE_LEGACY_WEB_ROUTES)
// Active headless gateways (sslcommerz, bkash, nagad, stripe, paypal) use /api/v1/payments/callback/{gateway}.
if (config('legacy.enable_legacy_web_routes', true)) {
    Route::get('/paypal/payment/done', [PaypalController::class, 'getDone'])->name('payment.done');
    Route::get('/paypal/payment/cancel', [PaypalController::class, 'getCancel'])->name('payment.cancel');
    Route::any('/stripe/success', [StripeController::class, 'success'])->name('stripe.success');
    Route::any('/stripe/cancel', [StripeController::class, 'cancel'])->name('stripe.cancel');
    Route::any('/tap/callback', [TapController::class, 'callback'])->name('tap.callback');
    Route::get('/paystack/payment/callback', [PaystackController::class, 'handleGatewayCallback']);
    Route::post('/razorpay/pay-with-razorpay', [RazorpayController::class, 'payment'])->name('payment.rozer');
    Route::post('/sslcommerz/success', [SslcommerzController::class, 'success']);
    Route::post('/sslcommerz/fail', [SslcommerzController::class, 'fail']);
    Route::post('/sslcommerz/cancel', [SslcommerzController::class, 'cancel']);
    Route::post('/sslcommerz/ipn', [SslcommerzController::class, 'ipn']);
    Route::get('/bkash/callback', [BkashController::class, 'callback'])->name('bkash.callback');
    Route::get('/nagad/callback', [NagadController::class, 'verify'])->name('nagad.callback');
    Route::any('/paymob/callback', [PaymobController::class, 'callback'])->name('paymob.callback');
    Route::any('/iyzico/payment/callback/{payment_type}/{amount?}/{payment_method?}/{combined_order_id?}/{customer_package_id?}/{seller_package_id?}', [IyzicoController::class, 'callback'])->name('iyzico.callback');
    Route::any('/mercadopago/payment/done', [MercadopagoController::class, 'paymentstatus'])->name('mercadopago.done');
    Route::any('/payhere/checkout/notify', [PayhereController::class, 'checkout_notify'])->name('payhere.checkout.notify');
    Route::get('/instamojo/payment/pay-success', [InstamojoController::class, 'success'])->name('instamojo.success');
    Route::post('/aamarpay/success', [AamarpayController::class, 'success'])->name('aamarpay.success');
    Route::post('/aamarpay/fail', [AamarpayController::class, 'fail'])->name('aamarpay.fail');
    Route::any('/ngenius/cart_payment_callback', [NgeniusController::class, 'cart_payment_callback'])->name('ngenius.cart_payment_callback');
    Route::any('/vogue-pay/success/{id}', [VoguepayController::class, 'paymentSuccess']);
    Route::any('/vogue-pay/failure/{id}', [VoguepayController::class, 'paymentFailure']);
    Route::get('/payku/callback/{id}', [PaykuController::class, 'callback'])->name('payku.result');
    Route::any('/authorizenet/cardtype', [AuthorizenetController::class, 'cardType'])->name('authorizenet.cardtype');
}
