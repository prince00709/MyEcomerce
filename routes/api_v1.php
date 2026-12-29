<?php

use App\Http\Controllers\Api\V1\Admin\AdminAiConversationController;
use App\Http\Controllers\Api\V1\Admin\AdminAiDashboardController;
use App\Http\Controllers\Api\V1\Admin\AdminAiFeatureController;
use App\Http\Controllers\Api\V1\Admin\AdminAiPromptController;
use App\Http\Controllers\Api\V1\Admin\AdminAiProviderController;
use App\Http\Controllers\Api\V1\Admin\AdminAiReportController;
use App\Http\Controllers\Api\V1\Admin\AdminCatalogController;
use App\Http\Controllers\Api\V1\Admin\AdminCatalogToolsController;
use App\Http\Controllers\Api\V1\Admin\AdminDashboardController;
use App\Http\Controllers\Api\V1\Admin\AdminExtendedController;
use App\Http\Controllers\Api\V1\Admin\AdminGroupProductController;
use App\Http\Controllers\Api\V1\Admin\AdminLocationController;
use App\Http\Controllers\Api\V1\Admin\AdminModuleController;
use App\Http\Controllers\Api\V1\Admin\AdminStockController;
use App\Http\Controllers\Api\V1\Admin\AdminOperationsController;
use App\Http\Controllers\Api\V1\Admin\AdminReportController;
use App\Http\Controllers\Api\V1\Admin\AdminSellerController;
use App\Http\Controllers\Api\V1\Admin\AdminSettingsController;
use App\Http\Controllers\Api\V1\Admin\AdminWebsiteSetupController;
use App\Http\Controllers\Api\V1\AiAssistantController;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\B2BController;
use App\Http\Controllers\Api\V1\BootstrapController;
use App\Http\Controllers\Api\V1\CartController;
use App\Http\Controllers\Api\V1\CatalogController;
use App\Http\Controllers\Api\V1\CheckoutController;
use App\Http\Controllers\Api\V1\CustomerController;
use App\Http\Controllers\Api\V1\ExtendedPortalController;
use App\Http\Controllers\Api\V1\GroupProductController;
use App\Http\Controllers\Api\V1\HomepageController;
use App\Http\Controllers\Api\V1\InvoiceController;
use App\Http\Controllers\Api\V1\SellerController;
use App\Http\Controllers\Api\V1\UploadController;
use App\Http\Controllers\Api\V1\VehicleController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| ecomerceNext REST API v1 (Next.js Headless Frontend)
|--------------------------------------------------------------------------
*/

// Global Bootstrap, Locale & Currency
Route::get('/bootstrap', [BootstrapController::class, 'index']);
Route::post('/locale', [BootstrapController::class, 'setLocale']);
Route::post('/currency', [BootstrapController::class, 'setCurrency']);

// Storefront AI Assistant
Route::prefix('ai')->middleware('module:ai.assistant')->group(function () {
    Route::get('/status', [AiAssistantController::class, 'status']);
    Route::get('/conversations', [AiAssistantController::class, 'listConversations'])->middleware('throttle:60,1');
    Route::post('/conversations', [AiAssistantController::class, 'createConversation'])->middleware('throttle:30,1');
    Route::get('/conversations/{uuid}', [AiAssistantController::class, 'showConversation'])->middleware('throttle:60,1');
    Route::delete('/conversations/{uuid}', [AiAssistantController::class, 'deleteConversation'])->middleware('throttle:30,1');
    Route::post('/conversations/{uuid}/messages', [AiAssistantController::class, 'sendMessage'])->middleware('throttle:20,1');
    Route::post('/conversations/{uuid}/messages/stream', [AiAssistantController::class, 'streamMessage'])->middleware('throttle:20,1');
    Route::post('/identify-image', [AiAssistantController::class, 'identifyImage'])->middleware('throttle:12,1');
    Route::post('/compatibility/explain', [AiAssistantController::class, 'explainCompatibility'])->middleware('throttle:20,1');
    Route::post('/compare/explain', [AiAssistantController::class, 'explainComparison'])->middleware('throttle:20,1');
    Route::get('/garages/recommend', [AiAssistantController::class, 'recommendGarages'])->middleware('throttle:30,1');
    Route::post('/recommendations/{id}/click', [AiAssistantController::class, 'trackRecommendationClick'])->middleware('throttle:60,1');
});

// Geo Location Lookups (Checkout & Customer Addresses)
Route::prefix('geo')->group(function () {
    Route::get('/countries', [ExtendedPortalController::class, 'countries']);
    Route::get('/countries/{countryId}/states', [ExtendedPortalController::class, 'states']);
    Route::get('/states/{stateId}/cities', [ExtendedPortalController::class, 'cities']);
});

// Authentication (Sanctum Stateful Cookie Auth)
Route::prefix('auth')->group(function () {
    Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:30,1');
    Route::post('/register', [AuthController::class, 'register'])->middleware('throttle:20,1');
    Route::post('/register-b2b', [AuthController::class, 'registerB2B'])->middleware('throttle:20,1');
    Route::post('/forgot-password', [AuthController::class, 'forgotPassword'])->middleware('throttle:10,1');
    Route::post('/reset-password', [AuthController::class, 'resetPassword'])->middleware('throttle:10,1');

    Route::middleware('auth:sanctum')->group(function () {
        Route::get('/me', [AuthController::class, 'me']);
        Route::post('/logout', [AuthController::class, 'logout']);
        Route::post('/stop-impersonation', [AuthController::class, 'stopImpersonation']);
    });
});

// Public Storefront & Content
Route::get('/homepage', [HomepageController::class, 'index']);
Route::post('/newsletter/subscribe', [HomepageController::class, 'subscribe'])->middleware('module:newsletter');
Route::post('/contact', [HomepageController::class, 'contact']);
Route::get('/pages/{slug}', [HomepageController::class, 'page'])->middleware('module:cms.pages');
Route::get('/blogs', [HomepageController::class, 'blogs'])->middleware('module:blog');
Route::get('/blogs/{slug}', [HomepageController::class, 'blogDetail'])->middleware('module:blog');
Route::get('/flash-deals', [HomepageController::class, 'flashDeals'])->middleware('module:flash_deals');
Route::get('/flash-deals/{slug}', [HomepageController::class, 'flashDealDetail'])->middleware('module:flash_deals');
Route::get('/todays-deal', [ExtendedPortalController::class, 'todaysDeal'])->middleware('module:flash_deals');
Route::get('/coupons', [ExtendedPortalController::class, 'publicCoupons'])->middleware('module:coupons');
Route::get('/sellers', [HomepageController::class, 'sellers'])->middleware('module:sellers');
Route::get('/shops', [HomepageController::class, 'sellers'])->middleware('module:sellers');
Route::post('/shops/register', [ExtendedPortalController::class, 'registerSeller'])->middleware(['throttle:15,1', 'module:sellers']);
Route::get('/shops/{slug}', [HomepageController::class, 'shopDetail'])->middleware('module:sellers');
Route::get('/seo/sitemap', [HomepageController::class, 'seoSitemap']);
Route::get('/feeds/meta-catalog.{format}', [AdminCatalogToolsController::class, 'metaCatalogPublicFeed'])
    ->where('format', 'csv|xml')
    ->middleware('module:meta_catalog');
Route::get('/orders/track', [ExtendedPortalController::class, 'trackOrderGet']);

// Automotive Vehicle Fitment Selector
Route::prefix('vehicles')->middleware('module:vehicle')->group(function () {
    Route::get('/makes', [VehicleController::class, 'makes']);
    Route::get('/makes/{makeId}/models', [VehicleController::class, 'models']);
    Route::get('/models/{modelId}/years', [VehicleController::class, 'years']);
    Route::get('/models/{modelId}/engines', [VehicleController::class, 'engines']);
    Route::post('/select', [VehicleController::class, 'selectVehicle']);
});

// Catalog, Search, Product Details & Compare
Route::get('/categories', [CatalogController::class, 'categories']);
Route::get('/categories/{slug}', [CatalogController::class, 'categoryDetail']);
Route::get('/brands', [CatalogController::class, 'brands'])->middleware('module:catalog.brands');
Route::get('/products/search', [CatalogController::class, 'search']);
Route::get('/products/suggestions', [CatalogController::class, 'suggestions']);
Route::get('/products/compare', [ExtendedPortalController::class, 'compareByIds'])->middleware('module:catalog.compare');
Route::get('/products/{slug}', [CatalogController::class, 'productDetail']);
Route::post('/products/{slug}/variant-price', [CatalogController::class, 'variantPrice']);
Route::post('/products/{slug}/queries', [CatalogController::class, 'submitQuery'])->middleware(['auth:sanctum', 'module:product_queries']);

// Group Products (Slot-based Bundles)
Route::prefix('bundles')->middleware('module:products.groups')->group(function () {
    Route::get('/', [GroupProductController::class, 'index']);
    Route::get('/{slug}', [GroupProductController::class, 'show']);
    Route::post('/{slug}/price', [GroupProductController::class, 'price']);
});

Route::get('/compare', [CatalogController::class, 'compareList'])->middleware('module:catalog.compare');
Route::post('/compare/toggle', [CatalogController::class, 'toggleCompare'])->middleware('module:catalog.compare');
Route::post('/compare/reset', [CatalogController::class, 'resetCompare'])->middleware('module:catalog.compare');

// ecomerceNext B2B Public Endpoints
Route::prefix('b2b')->middleware('module:wholesale')->group(function () {
    Route::get('/groups', [B2BController::class, 'customerGroups']);
    Route::get('/quick-order/samples', [B2BController::class, 'quickOrderSamples'])->middleware('module:quick_order');
    Route::get('/quick-order/lookup', [B2BController::class, 'quickOrderLookup'])->middleware('module:quick_order');
    Route::post('/quick-order/add-bulk', [B2BController::class, 'quickOrderAddBulk'])->middleware('module:quick_order');
    Route::post('/rfq', [B2BController::class, 'storeRfq'])->middleware('module:b2b_rfq');
});

// Shopping Cart (Guest + Authenticated)
Route::prefix('cart')->group(function () {
    Route::get('/', [CartController::class, 'index']);
    Route::post('/items', [CartController::class, 'addItem'])->middleware('module:orders');
    Route::patch('/items/{id}', [CartController::class, 'updateItem'])->middleware('module:orders');
    Route::delete('/items/{id}', [CartController::class, 'removeItem']);
    Route::post('/bundles', [GroupProductController::class, 'addToCart'])->middleware(['module:products.groups', 'module:orders']);
    Route::delete('/bundles/{hash}', [GroupProductController::class, 'removeFromCart']);
    Route::delete('/clear', [CartController::class, 'clear']);
    Route::post('/coupon', [CartController::class, 'applyCoupon'])->middleware('module:coupons');
    Route::delete('/coupon', [CartController::class, 'removeCoupon']);
});

// Online payment gateway return / callback routes (SSLCommerz, bKash, Nagad, Stripe, PayPal)
Route::match(['get', 'post'], '/payments/callback/{gateway}', [\App\Http\Controllers\Api\V1\PaymentCallbackController::class, 'handle']);

// Checkout, Locations & Order Tracking
Route::prefix('checkout')->group(function () {
    Route::get('/summary', [CheckoutController::class, 'summary']);
    Route::get('/locations/states/{countryId}', [CheckoutController::class, 'states']);
    Route::get('/locations/cities/{stateId}', [CheckoutController::class, 'cities']);
    Route::get('/locations/cities-by-country/{countryId}', [CheckoutController::class, 'citiesByCountry']);
    Route::get('/locations/areas/{cityId}', [CheckoutController::class, 'areas']);
    Route::get('/locations/districts/{cityId}', [CheckoutController::class, 'districts']);
    Route::post('/place-order', [CheckoutController::class, 'placeOrder'])->middleware('module:orders');
    Route::get('/confirmation/{code}', [CheckoutController::class, 'confirmation']);
    Route::post('/track-order', [CheckoutController::class, 'trackOrder']);
});

// Authenticated Media Uploads (Customer / Seller / Admin)
Route::middleware('auth:sanctum')->prefix('uploads')->group(function () {
    Route::get('/', [UploadController::class, 'index']);
    Route::post('/', [UploadController::class, 'store']);
    Route::delete('/{id}', [UploadController::class, 'destroy']);
});

// Secure Temporary Signed Invoice Download URL (Customer / Seller / Authorized Admin & Staff)
Route::middleware(['auth:sanctum', 'throttle:60,1'])
    ->get('/orders/{order}/invoice-url', [InvoiceController::class, 'signedUrl'])
    ->where('order', '[^/]+')
    ->name('api.v1.orders.invoice-url');

// Customer Dashboard APIs (Admin/Staff must use Customer Impersonation, which switches active user_type to customer)
Route::middleware(['auth:sanctum', 'api_v1_role:customer,seller'])->prefix('customer')->group(function () {
    Route::get('/dashboard', [CustomerController::class, 'dashboard']);
    Route::get('/wallet', [CustomerController::class, 'wallet']);
    Route::get('/orders', [CustomerController::class, 'orders']);
    Route::get('/orders/{id}', [CustomerController::class, 'orderDetail']);
    Route::post('/orders/{id}/cancel', [CustomerController::class, 'cancelOrder']);
    Route::post('/orders/{id}/reorder', [CustomerController::class, 'reorder']);

    Route::get('/addresses', [CustomerController::class, 'addresses']);
    Route::post('/addresses', [CustomerController::class, 'storeAddress']);
    Route::put('/addresses/{id}', [CustomerController::class, 'updateAddress']);
    Route::post('/addresses/{id}/default', [CustomerController::class, 'setDefaultAddress']);
    Route::delete('/addresses/{id}', [CustomerController::class, 'deleteAddress']);

    Route::get('/wishlist', [CustomerController::class, 'wishlist'])->middleware('module:catalog.wishlist');
    Route::post('/wishlist/toggle', [CustomerController::class, 'toggleWishlist'])->middleware('module:catalog.wishlist');
    Route::get('/wishlists', [CustomerController::class, 'wishlist'])->middleware('module:catalog.wishlist');
    Route::post('/wishlists/toggle', [CustomerController::class, 'toggleWishlist'])->middleware('module:catalog.wishlist');

    Route::get('/reviews', [CustomerController::class, 'reviews'])->middleware('module:catalog.reviews');
    Route::post('/reviews', [CustomerController::class, 'submitReview'])->middleware('module:catalog.reviews');

    Route::get('/rfqs', [CustomerController::class, 'rfqs'])->middleware('module:b2b_rfq');
    Route::get('/conversations', [CustomerController::class, 'conversations'])->middleware('module:conversations');
    Route::post('/conversations', [CustomerController::class, 'startConversation'])->middleware('module:conversations');
    Route::get('/conversations/{id}/messages', [CustomerController::class, 'conversationMessages'])->middleware('module:conversations');
    Route::post('/conversations/{id}/messages', [CustomerController::class, 'sendMessage'])->middleware('module:conversations');

    Route::get('/support-tickets', [CustomerController::class, 'supportTickets'])->middleware('module:support_tickets');
    Route::get('/support-tickets/{id}', [ExtendedPortalController::class, 'customerTicketDetail'])->middleware('module:support_tickets');
    Route::post('/support-tickets', [CustomerController::class, 'storeSupportTicket'])->middleware('module:support_tickets');
    Route::post('/support-tickets/{id}/reply', [CustomerController::class, 'replySupportTicket'])->middleware('module:support_tickets');

    Route::get('/queries', [CustomerController::class, 'queries'])->middleware('module:product_queries');
    Route::get('/club-points', [CustomerController::class, 'clubPoints'])->middleware('module:club_point');
    Route::get('/notifications', [CustomerController::class, 'notifications']);
    Route::post('/notifications/read-all', [CustomerController::class, 'markNotificationsRead']);

    // Extended Customer Modules (Refunds, Followed Sellers, Affiliate)
    // Note: GET /refunds stays open so customers can track pending refunds even if new refund creation is paused.
    Route::get('/refunds', [ExtendedPortalController::class, 'customerRefunds']);
    Route::post('/refunds', [ExtendedPortalController::class, 'storeCustomerRefund'])->middleware('module:refund_request');
    Route::get('/followed-sellers', [ExtendedPortalController::class, 'followedSellers'])->middleware('module:sellers');
    Route::post('/followed-sellers/{shopId}/toggle', [ExtendedPortalController::class, 'toggleFollowSeller'])->middleware('module:sellers');
    Route::get('/affiliate', [ExtendedPortalController::class, 'customerAffiliate'])->middleware('module:affiliate_system');
    Route::post('/affiliate/apply', [ExtendedPortalController::class, 'applyAffiliate'])->middleware('module:affiliate_system');
    Route::post('/affiliate/withdraw', [ExtendedPortalController::class, 'withdrawAffiliate'])->middleware('module:affiliate_system');

    Route::put('/profile', [CustomerController::class, 'updateProfile']);
    Route::post('/change-password', [CustomerController::class, 'changePassword']);
    Route::put('/password', [CustomerController::class, 'changePassword']);
});

// Seller / Vendor Dashboard APIs
Route::middleware(['auth:sanctum', 'api_v1_role:seller,admin'])->prefix('seller')->group(function () {
    Route::get('/dashboard', [SellerController::class, 'dashboard']);
    Route::get('/products/meta', [SellerController::class, 'productMeta']);
    Route::get('/products', [SellerController::class, 'products']);
    Route::get('/products/{id}', [SellerController::class, 'showProduct']);
    Route::post('/products', [SellerController::class, 'storeProduct']);
    Route::post('/products/bulk-action', [SellerController::class, 'bulkProductAction']);
    Route::put('/products/{id}', [SellerController::class, 'updateProduct']);
    Route::post('/products/{id}/toggle-published', [ExtendedPortalController::class, 'toggleSellerProductPublished']);
    Route::post('/products/{id}/duplicate', [ExtendedPortalController::class, 'duplicateSellerProduct']);
    Route::delete('/products/{id}', [SellerController::class, 'deleteProduct']);

    Route::get('/orders', [SellerController::class, 'orders']);
    Route::get('/orders/{id}', [SellerController::class, 'orderDetail']);
    Route::match(['put', 'patch'], '/orders/{id}/status', [SellerController::class, 'updateOrderStatus']);

    Route::get('/earnings', [SellerController::class, 'earnings']);
    Route::get('/financial-history', [ExtendedPortalController::class, 'sellerFinancialHistory']);
    Route::get('/withdrawals', [SellerController::class, 'withdrawals']);
    Route::post('/withdrawals', [SellerController::class, 'storeWithdrawal']);
    Route::delete('/withdrawals/{id}', [SellerController::class, 'cancelWithdrawal']);

    Route::get('/reviews', [SellerController::class, 'reviews']);
    Route::get('/queries', [SellerController::class, 'queries']);
    Route::post('/queries/{id}/reply', [SellerController::class, 'replyQuery']);

    Route::get('/coupons', [SellerController::class, 'coupons'])->middleware('module:coupons');
    Route::post('/coupons', [SellerController::class, 'storeCoupon'])->middleware('module:coupons');
    Route::put('/coupons/{id}', [SellerController::class, 'updateCoupon'])->middleware('module:coupons');
    Route::post('/coupons/{id}/toggle-status', [SellerController::class, 'toggleCouponStatus'])->middleware('module:coupons');
    Route::delete('/coupons/{id}', [SellerController::class, 'deleteCoupon'])->middleware('module:coupons');

    Route::get('/shop', [SellerController::class, 'shopSettings']);
    Route::put('/shop', [SellerController::class, 'updateShopSettings']);

    // Extended Seller Modules (Conversations, Tickets, Notifications, Verification, Profile, POS, Packages)
    Route::get('/conversations', [ExtendedPortalController::class, 'sellerConversations'])->middleware('module:conversations');
    Route::get('/conversations/{id}/messages', [ExtendedPortalController::class, 'sellerConversationMessages'])->middleware('module:conversations');
    Route::post('/conversations/{id}/messages', [ExtendedPortalController::class, 'replySellerConversation'])->middleware('module:conversations');
    Route::get('/support-tickets', [ExtendedPortalController::class, 'sellerTickets'])->middleware('module:support_tickets');
    Route::get('/support-tickets/{id}', [ExtendedPortalController::class, 'sellerTicketDetail'])->middleware('module:support_tickets');
    Route::post('/support-tickets', [ExtendedPortalController::class, 'storeSellerTicket'])->middleware('module:support_tickets');
    Route::post('/support-tickets/{id}/reply', [ExtendedPortalController::class, 'replySellerTicket'])->middleware('module:support_tickets');
    Route::get('/notifications', [ExtendedPortalController::class, 'sellerNotifications']);
    Route::post('/notifications/read-all', [ExtendedPortalController::class, 'markSellerNotificationsRead']);
    Route::get('/verification', [ExtendedPortalController::class, 'sellerVerification'])->middleware('module:sellers.verification');
    Route::post('/verification', [ExtendedPortalController::class, 'submitSellerVerification'])->middleware('module:sellers.verification');
    Route::get('/profile', [ExtendedPortalController::class, 'sellerProfile']);
    Route::put('/profile', [ExtendedPortalController::class, 'updateSellerProfile']);
    Route::post('/change-password', [ExtendedPortalController::class, 'changeSellerPassword']);
    Route::get('/pos/products', [ExtendedPortalController::class, 'sellerPosProducts'])->middleware('module:pos');
    Route::post('/pos/orders', [ExtendedPortalController::class, 'sellerPosPlaceOrder'])->middleware(['module:pos', 'module:orders']);
    Route::get('/packages', [ExtendedPortalController::class, 'sellerPackages'])->middleware('module:seller_subscription');
});

// Admin Dashboard APIs
Route::middleware(['auth:sanctum', 'api_v1_role:admin,staff'])->prefix('admin')->group(function () {
    Route::get('/dashboard', [AdminDashboardController::class, 'overview']);
    Route::prefix('reports')->middleware('module:reports')->group(function () {
        Route::get('/', [AdminDashboardController::class, 'reports']);
        Route::get('/summary', [AdminDashboardController::class, 'reports']);
        Route::get('/filters-meta', [AdminReportController::class, 'filtersMeta']);
        Route::get('/earning-payout', [AdminReportController::class, 'earningPayout']);
        Route::get('/earning-payout/net-sales', [AdminReportController::class, 'netSales']);
        Route::get('/earning-payout/payouts', [AdminReportController::class, 'payoutsBreakdown']);
        Route::get('/earning-payout/sale-analytic', [AdminReportController::class, 'saleAnalytic']);
        Route::get('/earning-payout/payout-analytic', [AdminReportController::class, 'payoutAnalytic']);
        Route::get('/inhouse-sales', [AdminReportController::class, 'inhouseSales']);
        Route::get('/seller-sales', [AdminReportController::class, 'sellerSales']);
        Route::get('/stock', [AdminReportController::class, 'stockReport']);
        Route::get('/wishlist', [AdminReportController::class, 'wishlistReport']);
        Route::get('/user-searches', [AdminReportController::class, 'userSearches']);
        Route::get('/commission-history', [AdminReportController::class, 'commissionHistory']);
        Route::get('/orders-analytics', [AdminReportController::class, 'ordersAnalytics']);
    });

    Route::get('/products', [AdminCatalogController::class, 'products'])->middleware('module:products');
    Route::get('/products/meta', [AdminCatalogController::class, 'productMeta'])->middleware('module:products');
    Route::post('/products/bulk-action', [AdminCatalogController::class, 'bulkProductAction'])->middleware('module:products');
    Route::prefix('products/stock')->middleware('module:products.stock')->group(function () {
        Route::get('/', [AdminStockController::class, 'index']);
        Route::get('/history', [AdminStockController::class, 'history']);
        Route::post('/{id}/adjust', [AdminStockController::class, 'adjust']);
        Route::post('/{id}/threshold', [AdminStockController::class, 'updateThreshold']);
        Route::post('/{id}/tracking', [AdminStockController::class, 'toggleTracking']);
    });
    Route::prefix('group-products')->middleware('module:products.groups')->group(function () {
        Route::get('/', [AdminGroupProductController::class, 'index']);
        Route::get('/meta', [AdminGroupProductController::class, 'meta']);
        Route::get('/{id}', [AdminGroupProductController::class, 'show']);
        Route::post('/', [AdminGroupProductController::class, 'store']);
        Route::put('/{id}', [AdminGroupProductController::class, 'update']);
        Route::post('/{id}/toggle', [AdminGroupProductController::class, 'toggle']);
        Route::delete('/{id}', [AdminGroupProductController::class, 'destroy']);
    });
    Route::middleware('module:catalog.bulk_tools')->group(function () {
        Route::get('/products/bulk-import/meta', [AdminCatalogToolsController::class, 'bulkImportMeta']);
        Route::get('/products/bulk-import/template', [AdminCatalogToolsController::class, 'bulkImportTemplate']);
        Route::get('/products/bulk-import/reference/{type}', [AdminCatalogToolsController::class, 'bulkImportReference']);
        Route::post('/products/bulk-import', [AdminCatalogToolsController::class, 'bulkImport']);
        Route::get('/products/bulk-export/count', [AdminCatalogToolsController::class, 'bulkExportCount']);
        Route::get('/products/bulk-export', [AdminCatalogToolsController::class, 'bulkExport']);
    });
    Route::get('/products/{id}', [AdminExtendedController::class, 'showProduct'])->middleware('module:products');
    Route::post('/products', [AdminCatalogController::class, 'storeProduct'])->middleware('module:products');
    Route::post('/products/{id}/duplicate', [AdminCatalogController::class, 'duplicateProduct'])->middleware('module:products');
    Route::put('/products/{id}', [AdminExtendedController::class, 'updateProduct'])->middleware('module:products');
    Route::patch('/products/{id}/flags', [AdminCatalogController::class, 'updateProductFlag'])->middleware('module:products');
    Route::post('/products/{id}/toggle', [AdminExtendedController::class, 'toggleProductField'])->middleware('module:products');
    Route::delete('/products/{id}', [AdminCatalogController::class, 'deleteProduct'])->middleware('module:products');

    Route::middleware('module:catalog.categories')->group(function () {
        Route::get('/categories/discounts', [AdminCatalogToolsController::class, 'categoryDiscounts']);
        Route::post('/categories/discounts', [AdminCatalogToolsController::class, 'setCategoryDiscount']);
        Route::get('/categories', [AdminCatalogController::class, 'categories']);
        Route::post('/categories', [AdminCatalogController::class, 'storeCategory']);
        Route::put('/categories/{id}', [AdminCatalogController::class, 'updateCategory']);
        Route::delete('/categories/{id}', [AdminCatalogController::class, 'deleteCategory']);
    });

    Route::get('/meta-catalog/summary', [AdminCatalogToolsController::class, 'metaCatalogSummary'])->middleware('module:meta_catalog');
    Route::get('/meta-catalog/download/{format}', [AdminCatalogToolsController::class, 'metaCatalogDownload'])
        ->where('format', 'csv|xml')
        ->middleware('module:meta_catalog');

    Route::middleware('module:catalog.brands')->group(function () {
        Route::get('/brands', [AdminCatalogController::class, 'brands']);
        Route::post('/brands', [AdminCatalogController::class, 'storeBrand']);
        Route::put('/brands/{id}', [AdminCatalogController::class, 'updateBrand']);
        Route::delete('/brands/{id}', [AdminCatalogController::class, 'deleteBrand']);
    });

    Route::middleware('module:catalog.attributes')->group(function () {
        Route::get('/attributes', [AdminExtendedController::class, 'attributes']);
        Route::post('/attributes', [AdminExtendedController::class, 'storeAttribute']);
        Route::post('/attributes/{id}/values', [AdminExtendedController::class, 'storeAttributeValue']);
        Route::delete('/attributes/{id}', [AdminExtendedController::class, 'deleteAttribute']);
        Route::post('/colors', [AdminExtendedController::class, 'storeColor']);
        Route::delete('/colors/{id}', [AdminExtendedController::class, 'deleteColor']);
    });

    Route::get('/reviews', [AdminExtendedController::class, 'reviews'])->middleware('module:catalog.reviews');
    Route::post('/reviews/{id}/toggle', [AdminExtendedController::class, 'toggleReview'])->middleware('module:catalog.reviews');

    Route::get('/vehicles/makes', [AdminCatalogController::class, 'vehicleMakes'])->middleware('module:vehicle');
    Route::post('/vehicles/makes', [AdminCatalogController::class, 'storeVehicleMake'])->middleware('module:vehicle');
    Route::put('/vehicles/makes/{id}', [AdminCatalogController::class, 'updateVehicleMake'])->middleware('module:vehicle');
    Route::delete('/vehicles/makes/{id}', [AdminCatalogController::class, 'deleteVehicleMake'])->middleware('module:vehicle');
    Route::post('/vehicles/makes/{makeId}/models', [AdminCatalogController::class, 'storeVehicleModel'])->middleware('module:vehicle');

    Route::get('/orders', [AdminOperationsController::class, 'orders']);
    Route::get('/orders/{id}', [AdminOperationsController::class, 'orderDetail']);
    Route::match(['put', 'patch'], '/orders/{id}/status', [AdminOperationsController::class, 'updateOrderStatus']);
    Route::delete('/orders/{id}', [AdminOperationsController::class, 'deleteOrder']);

    Route::get('/customers', [AdminOperationsController::class, 'customers']);
    Route::post('/customers', [AdminOperationsController::class, 'storeCustomer']);
    Route::get('/customers/{id}', [AdminOperationsController::class, 'showCustomer']);
    Route::put('/customers/{id}', [AdminOperationsController::class, 'updateCustomer']);
    Route::delete('/customers/{id}', [AdminOperationsController::class, 'deleteCustomer']);
    Route::post('/customers/{id}/toggle-ban', [AdminOperationsController::class, 'toggleCustomerBan']);
    Route::post('/customers/{id}/ban', [AdminOperationsController::class, 'toggleCustomerBan']);
    Route::post('/customers/{id}/impersonate', [AdminOperationsController::class, 'impersonateCustomer']);

    Route::get('/sellers', [AdminSellerController::class, 'index']);
    Route::post('/sellers', [AdminSellerController::class, 'store']);
    Route::post('/sellers/bulk-action', [AdminSellerController::class, 'bulkAction']);
    Route::get('/sellers/payouts', [AdminSellerController::class, 'payouts']);
    Route::get('/sellers/commission-settings', [AdminSellerController::class, 'commissionSettings']);
    Route::post('/sellers/commission-settings', [AdminSellerController::class, 'updateCommissionSettings']);
    Route::get('/sellers/seller-type-commissions', [AdminSellerController::class, 'sellerTypeCommissions']);
    Route::post('/sellers/seller-type-commissions', [AdminSellerController::class, 'updateSellerTypeCommissions']);
    Route::get('/sellers/category-commissions', [AdminSellerController::class, 'categoryCommissions']);
    Route::post('/sellers/category-commissions/{categoryId}', [AdminSellerController::class, 'updateCategoryCommission']);
    Route::get('/sellers/verification-form', [AdminSellerController::class, 'getVerificationForm']);
    Route::post('/sellers/verification-form', [AdminSellerController::class, 'saveVerificationForm']);
    Route::get('/sellers/{id}', [AdminSellerController::class, 'show']);
    Route::put('/sellers/{id}', [AdminSellerController::class, 'update']);
    Route::delete('/sellers/{id}', [AdminSellerController::class, 'destroy']);
    Route::patch('/sellers/{id}/approval', [AdminOperationsController::class, 'updateSellerApproval']);
    Route::post('/sellers/{id}/verify', [AdminExtendedController::class, 'verifySellerAlias']);
    Route::post('/sellers/{id}/approve-registration', [AdminSellerController::class, 'approveRegistration']);
    Route::post('/sellers/{id}/toggle-ban', [AdminSellerController::class, 'toggleBan']);
    Route::post('/sellers/{id}/toggle-suspicious', [AdminSellerController::class, 'toggleSuspicious']);
    Route::post('/sellers/{id}/impersonate', [AdminSellerController::class, 'impersonate']);
    Route::post('/sellers/{id}/rating-followers', [AdminSellerController::class, 'updateRatingFollowers']);
    Route::post('/sellers/{id}/commission', [AdminSellerController::class, 'updateSellerCommission']);
    Route::post('/sellers/{id}/pay', [AdminSellerController::class, 'paySeller']);
    Route::get('/withdrawals', [AdminOperationsController::class, 'withdrawals']);
    Route::post('/withdrawals/{id}/approve', [AdminOperationsController::class, 'approveWithdrawal']);
    Route::get('/payout-requests', [AdminOperationsController::class, 'withdrawals']);
    Route::post('/payout-requests/{id}/approve', [AdminOperationsController::class, 'approveWithdrawal']);

    Route::get('/ecomercenext/homepage', [AdminOperationsController::class, 'homepageConfig']);
    Route::get('/ecomercenext/homepage-sections', [AdminExtendedController::class, 'homepageSectionsList']);
    Route::post('/ecomercenext/homepage/sections/reorder', [AdminOperationsController::class, 'reorderHomepageSections']);
    Route::put('/ecomercenext/homepage/sections/{id}', [AdminOperationsController::class, 'updateHomepageSection']);
    Route::put('/ecomercenext/homepage-sections/{id}', [AdminOperationsController::class, 'updateHomepageSection']);
    Route::post('/ecomercenext/homepage/banners', [AdminOperationsController::class, 'storeTopBanner']);
    Route::put('/ecomercenext/homepage/banners/{id}', [AdminOperationsController::class, 'updateTopBanner']);
    Route::delete('/ecomercenext/homepage/banners/{id}', [AdminOperationsController::class, 'deleteTopBanner']);
    Route::post('/ecomercenext/homepage/testimonials', [AdminOperationsController::class, 'storeTestimonial']);
    Route::put('/ecomercenext/homepage/testimonials/{id}', [AdminOperationsController::class, 'updateTestimonial']);
    Route::delete('/ecomercenext/homepage/testimonials/{id}', [AdminOperationsController::class, 'deleteTestimonial']);
    Route::post('/ecomercenext/homepage/partners', [AdminOperationsController::class, 'storePartner']);
    Route::put('/ecomercenext/homepage/partners/{id}', [AdminOperationsController::class, 'updatePartner']);
    Route::delete('/ecomercenext/homepage/partners/{id}', [AdminOperationsController::class, 'deletePartner']);

    Route::get('/ecomercenext/b2b', [AdminOperationsController::class, 'b2bOverview'])->middleware('module:b2b_rfq');
    Route::get('/ecomercenext/b2b-accounts', [AdminExtendedController::class, 'b2bAccountsList'])->middleware('module:b2b_rfq');
    Route::match(['post', 'patch'], '/ecomercenext/b2b/accounts/{id}', [AdminOperationsController::class, 'updateB2BAccount'])->middleware('module:b2b_rfq');
    Route::match(['post', 'patch'], '/ecomercenext/b2b-accounts/{id}/status', [AdminOperationsController::class, 'updateB2BAccount'])->middleware('module:b2b_rfq');
    Route::get('/ecomercenext/rfqs', [AdminExtendedController::class, 'rfqsList'])->middleware('module:b2b_rfq');
    Route::post('/ecomercenext/rfqs', [AdminOperationsController::class, 'storeRfq'])->middleware('module:b2b_rfq');
    Route::match(['put', 'patch'], '/ecomercenext/b2b/rfqs/{id}', [AdminOperationsController::class, 'updateRfq'])->middleware('module:b2b_rfq');
    Route::match(['put', 'patch'], '/ecomercenext/rfqs/{id}', [AdminOperationsController::class, 'updateRfq'])->middleware('module:b2b_rfq');
    Route::delete('/ecomercenext/rfqs/{id}', [AdminOperationsController::class, 'deleteRfq'])->middleware('module:b2b_rfq');

    Route::get('/settings', [AdminSettingsController::class, 'settings']);
    Route::put('/settings', [AdminSettingsController::class, 'updateSettings']);
    Route::post('/settings/reveal-secret', [AdminSettingsController::class, 'revealSecret'])->middleware('throttle:30,1');
    Route::post('/settings/test-smtp', [AdminSettingsController::class, 'testSmtp']);

    // Website Setup Suite
    Route::prefix('website')->group(function () {
        Route::get('/select-homepage', [AdminWebsiteSetupController::class, 'getSelectHomepage']);
        Route::put('/select-homepage', [AdminWebsiteSetupController::class, 'updateSelectHomepage']);
        Route::get('/select-header', [AdminWebsiteSetupController::class, 'getSelectHeader']);
        Route::put('/select-header', [AdminWebsiteSetupController::class, 'updateSelectHeader']);
        Route::get('/homepage-settings', [AdminWebsiteSetupController::class, 'getHomepageSettings']);
        Route::put('/homepage-settings', [AdminWebsiteSetupController::class, 'updateHomepageSettings']);
        Route::get('/auth-layout', [AdminWebsiteSetupController::class, 'getAuthLayout']);
        Route::put('/auth-layout', [AdminWebsiteSetupController::class, 'updateAuthLayout']);
        Route::get('/header', [AdminWebsiteSetupController::class, 'getHeader']);
        Route::put('/header', [AdminWebsiteSetupController::class, 'updateHeader']);
        Route::get('/header-menu', [AdminWebsiteSetupController::class, 'getHeaderMenu']);
        Route::put('/header-menu', [AdminWebsiteSetupController::class, 'updateHeaderMenu']);
        Route::get('/footer', [AdminWebsiteSetupController::class, 'getFooter']);
        Route::put('/footer', [AdminWebsiteSetupController::class, 'updateFooter']);
        Route::get('/appearance', [AdminWebsiteSetupController::class, 'getAppearance']);
        Route::put('/appearance', [AdminWebsiteSetupController::class, 'updateAppearance']);
        Route::get('/pages', [AdminWebsiteSetupController::class, 'getPages']);
        Route::post('/pages', [AdminWebsiteSetupController::class, 'storePage']);
        Route::put('/pages/{id}', [AdminWebsiteSetupController::class, 'updatePage']);
        Route::post('/pages/{id}/draft', [AdminWebsiteSetupController::class, 'savePageDraft']);
        Route::get('/pages/{id}/revisions', [AdminWebsiteSetupController::class, 'getPageRevisions']);
        Route::post('/pages/{id}/revisions/{revisionId}/restore', [AdminWebsiteSetupController::class, 'restorePageRevision']);
        Route::delete('/pages/{id}', [AdminWebsiteSetupController::class, 'deletePage']);
    });
    Route::get('/marketing', [AdminSettingsController::class, 'marketing'])->middleware('module:marketing');
    Route::get('/marketing/affiliate', [AdminExtendedController::class, 'affiliateOverview'])->middleware('module:affiliate_system');
    Route::put('/marketing/affiliate/config', [AdminExtendedController::class, 'updateAffiliateConfig'])->middleware('module:affiliate_system');
    Route::get('/marketing/club-points', [AdminExtendedController::class, 'clubPointsOverview'])->middleware('module:club_point');
    Route::put('/marketing/club-points/config', [AdminExtendedController::class, 'updateClubPointConfig'])->middleware('module:club_point');
    Route::post('/marketing/club-points/award', [AdminExtendedController::class, 'awardClubPoints'])->middleware('module:club_point');
    Route::post('/marketing/club-points/{id}/redeem', [AdminExtendedController::class, 'redeemClubPoint'])->middleware('module:club_point');
    Route::post('/marketing/bulk-action', [AdminExtendedController::class, 'bulkMarketingAction']);
    Route::get('/coupons', [AdminExtendedController::class, 'coupons'])->middleware('module:coupons');
    Route::post('/coupons', [AdminExtendedController::class, 'storeCoupon'])->middleware('module:coupons');
    Route::put('/coupons/{id}', [AdminExtendedController::class, 'updateCoupon'])->middleware('module:coupons');
    Route::post('/coupons/{id}/toggle', [AdminExtendedController::class, 'toggleCoupon'])->middleware('module:coupons');
    Route::post('/coupons/{id}/duplicate', [AdminExtendedController::class, 'duplicateCoupon'])->middleware('module:coupons');
    Route::delete('/coupons/{id}', [AdminExtendedController::class, 'deleteCoupon'])->middleware('module:coupons');
    Route::get('/subscribers', [AdminExtendedController::class, 'subscribers'])->middleware('module:newsletter');
    Route::post('/subscribers', [AdminExtendedController::class, 'storeSubscriber'])->middleware('module:newsletter');
    Route::put('/subscribers/{id}', [AdminExtendedController::class, 'updateSubscriber'])->middleware('module:newsletter');
    Route::post('/subscribers/bulk-import', [AdminExtendedController::class, 'bulkImportSubscribers'])->middleware('module:newsletter');
    Route::post('/subscribers/bulk-delete', [AdminExtendedController::class, 'bulkDeleteSubscribers'])->middleware('module:newsletter');
    Route::delete('/subscribers/{id}', [AdminExtendedController::class, 'deleteSubscriber'])->middleware('module:newsletter');
    Route::get('/pages', [AdminExtendedController::class, 'pages'])->middleware('module:cms.pages');
    Route::post('/pages', [AdminSettingsController::class, 'storePage'])->middleware('module:cms.pages');
    Route::put('/pages/{id}', [AdminExtendedController::class, 'updatePage'])->middleware('module:cms.pages');
    Route::delete('/pages/{id}', [AdminExtendedController::class, 'deletePage'])->middleware('module:cms.pages');
    Route::get('/blogs', [AdminExtendedController::class, 'blogs'])->middleware('module:blog');
    Route::post('/blogs', [AdminExtendedController::class, 'storeBlog'])->middleware('module:blog');
    Route::put('/blogs/{id}', [AdminExtendedController::class, 'updateBlog'])->middleware('module:blog');
    Route::post('/blogs/{id}/toggle', [AdminExtendedController::class, 'toggleBlog'])->middleware('module:blog');
    Route::delete('/blogs/{id}', [AdminExtendedController::class, 'deleteBlog'])->middleware('module:blog');
    Route::post('/blog-categories', [AdminExtendedController::class, 'storeBlogCategory'])->middleware('module:blog');
    Route::put('/blog-categories/{id}', [AdminExtendedController::class, 'updateBlogCategory'])->middleware('module:blog');
    Route::delete('/blog-categories/{id}', [AdminExtendedController::class, 'deleteBlogCategory'])->middleware('module:blog');
    Route::get('/flash-deals', [AdminExtendedController::class, 'flashDeals'])->middleware('module:flash_deals');
    Route::post('/flash-deals', [AdminExtendedController::class, 'storeFlashDeal'])->middleware('module:flash_deals');
    Route::put('/flash-deals/{id}', [AdminExtendedController::class, 'updateFlashDeal'])->middleware('module:flash_deals');
    Route::post('/flash-deals/{id}/toggle', [AdminExtendedController::class, 'toggleFlashDeal'])->middleware('module:flash_deals');
    Route::post('/flash-deals/{id}/featured', [AdminExtendedController::class, 'toggleFlashDealFeatured'])->middleware('module:flash_deals');
    Route::post('/flash-deals/{id}/duplicate', [AdminExtendedController::class, 'duplicateFlashDeal'])->middleware('module:flash_deals');
    Route::delete('/flash-deals/{id}', [AdminExtendedController::class, 'deleteFlashDeal'])->middleware('module:flash_deals');

    Route::get('/shipping', [AdminExtendedController::class, 'shippingOverview']);
    Route::post('/shipping/provider-toggle', [AdminExtendedController::class, 'toggleShippingProvider']);
    Route::post('/shipping/provider-credentials', [AdminExtendedController::class, 'saveShippingProviderCredentials']);
    Route::post('/shipping/strategy', [AdminExtendedController::class, 'updateShippingStrategy']);
    Route::post('/shipping/config', [AdminExtendedController::class, 'updateShippingConfig']);
    Route::post('/shipping/countries', [AdminExtendedController::class, 'storeCountry']);
    Route::put('/shipping/countries/{id}', [AdminExtendedController::class, 'updateCountry']);
    Route::post('/shipping/countries/{id}/toggle', [AdminExtendedController::class, 'toggleCountry']);
    Route::post('/shipping/countries/bulk-status', [AdminExtendedController::class, 'bulkStatusCountries']);
    Route::post('/shipping/carriers', [AdminExtendedController::class, 'storeCarrier']);
    Route::put('/shipping/carriers/{id}', [AdminExtendedController::class, 'updateCarrier']);
    Route::post('/shipping/carriers/{id}/toggle', [AdminExtendedController::class, 'toggleCarrier']);
    Route::delete('/shipping/carriers/{id}', [AdminExtendedController::class, 'deleteCarrier']);
    Route::post('/shipping/zones', [AdminExtendedController::class, 'storeZone']);
    Route::put('/shipping/zones/{id}', [AdminExtendedController::class, 'updateZone']);
    Route::post('/shipping/zones/{id}/toggle', [AdminExtendedController::class, 'toggleZone']);
    Route::delete('/shipping/zones/{id}', [AdminExtendedController::class, 'deleteZone']);
    Route::post('/shipping/pickup-points', [AdminExtendedController::class, 'storePickupPoint']);
    Route::put('/shipping/pickup-points/{id}', [AdminExtendedController::class, 'updatePickupPoint']);
    Route::post('/shipping/pickup-points/{id}/toggle', [AdminExtendedController::class, 'togglePickupPoint']);
    Route::delete('/shipping/pickup-points/{id}', [AdminExtendedController::class, 'deletePickupPoint']);

    // Locations & Area Rates (Country -> Division/State -> District/City -> Area)
    Route::get('/shipping/locations/summary', [AdminLocationController::class, 'summary']);
    Route::get('/shipping/locations/states', [AdminLocationController::class, 'states']);
    Route::post('/shipping/locations/states', [AdminLocationController::class, 'storeState']);
    Route::put('/shipping/locations/states/{id}', [AdminLocationController::class, 'updateState']);
    Route::post('/shipping/locations/states/{id}/toggle', [AdminLocationController::class, 'toggleState']);
    Route::post('/shipping/locations/states/bulk-status', [AdminLocationController::class, 'bulkStatusStates']);
    Route::get('/shipping/locations/cities', [AdminLocationController::class, 'cities']);
    Route::post('/shipping/locations/cities', [AdminLocationController::class, 'storeCity']);
    Route::put('/shipping/locations/cities/{id}', [AdminLocationController::class, 'updateCity']);
    Route::post('/shipping/locations/cities/{id}/toggle', [AdminLocationController::class, 'toggleCity']);
    Route::post('/shipping/locations/cities/bulk-update', [AdminLocationController::class, 'bulkUpdateCities']);
    Route::get('/shipping/locations/areas', [AdminLocationController::class, 'areas']);
    Route::post('/shipping/locations/areas', [AdminLocationController::class, 'storeArea']);
    Route::put('/shipping/locations/areas/{id}', [AdminLocationController::class, 'updateArea']);
    Route::post('/shipping/locations/areas/{id}/toggle', [AdminLocationController::class, 'toggleArea']);
    Route::delete('/shipping/locations/areas/{id}', [AdminLocationController::class, 'deleteArea']);
    Route::post('/shipping/locations/areas/bulk-update', [AdminLocationController::class, 'bulkUpdateAreas']);
    Route::post('/shipping/locations/seed-areas', [AdminLocationController::class, 'seedStarterAreas']);

    Route::get('/payments', [AdminExtendedController::class, 'paymentsOverview']);
    Route::post('/payments/toggle', [AdminExtendedController::class, 'togglePaymentMethod']);
    Route::post('/payments/credentials', [AdminExtendedController::class, 'savePaymentCredentials']);
    Route::post('/currencies', [AdminExtendedController::class, 'storeCurrency']);
    Route::put('/currencies/{id}', [AdminSettingsController::class, 'updateCurrency']);
    Route::post('/currencies/{id}/toggle', [AdminExtendedController::class, 'toggleCurrency']);
    Route::post('/currencies/bulk-status', [AdminExtendedController::class, 'bulkCurrencyStatus']);
    Route::get('/currencies/rates/preview', [\App\Http\Controllers\Api\V1\Admin\AdminCurrencyRateController::class, 'preview']);
    Route::post('/currencies/rates/apply', [\App\Http\Controllers\Api\V1\Admin\AdminCurrencyRateController::class, 'apply']);
    Route::get('/currencies/rates/history', [\App\Http\Controllers\Api\V1\Admin\AdminCurrencyRateController::class, 'history']);
    Route::post('/currencies/{id}/lock', [\App\Http\Controllers\Api\V1\Admin\AdminCurrencyRateController::class, 'toggleLock']);
    Route::post('/taxes', [AdminExtendedController::class, 'storeTax']);
    Route::put('/taxes/{id}', [AdminSettingsController::class, 'updateTax']);
    Route::post('/taxes/{id}/toggle', [AdminExtendedController::class, 'toggleTax']);
    Route::delete('/taxes/{id}', [AdminExtendedController::class, 'deleteTax']);
    Route::post('/manual-payments', [AdminExtendedController::class, 'storeManualPayment']);
    Route::put('/manual-payments/{id}', [AdminExtendedController::class, 'updateManualPayment']);
    Route::delete('/manual-payments/{id}', [AdminExtendedController::class, 'deleteManualPayment']);

    Route::get('/support', [AdminExtendedController::class, 'supportOverview']);
    Route::post('/support/tickets/{id}/reply', [AdminExtendedController::class, 'replyTicket'])->middleware('module:support_tickets');
    Route::delete('/support/tickets/{id}', [AdminExtendedController::class, 'deleteTicket'])->middleware('module:support_tickets');
    Route::post('/support/conversations/{id}/reply', [AdminExtendedController::class, 'replyConversation'])->middleware('module:conversations');
    Route::delete('/support/conversations/{id}', [AdminExtendedController::class, 'deleteConversation'])->middleware('module:conversations');
    Route::post('/support/queries/{id}/reply', [AdminExtendedController::class, 'replyQuery'])->middleware('module:product_queries');
    Route::delete('/support/queries/{id}', [AdminExtendedController::class, 'deleteQuery'])->middleware('module:product_queries');
    Route::post('/support/contacts/{id}/reply', [AdminExtendedController::class, 'replyContact']);
    Route::delete('/support/contacts/{id}', [AdminExtendedController::class, 'deleteContact']);

    Route::get('/uploads', [AdminExtendedController::class, 'uploads']);
    Route::delete('/uploads/{id}', [AdminExtendedController::class, 'deleteUpload']);

    Route::get('/languages', [AdminExtendedController::class, 'languages']);
    Route::post('/languages', [AdminExtendedController::class, 'storeLanguage']);
    Route::put('/languages/{id}', [AdminSettingsController::class, 'updateLanguage']);
    Route::post('/languages/{id}/toggle', [AdminExtendedController::class, 'toggleLanguage']);
    Route::delete('/languages/{id}', [AdminSettingsController::class, 'deleteLanguage']);

    Route::prefix('translations')->middleware(\App\Http\Middleware\ManageTranslationsPermission::class)->group(function () {
        $controller = \App\Http\Controllers\Api\V1\Admin\AdminTranslationController::class;
        Route::get('/', [$controller, 'index']);
        Route::post('/', [$controller, 'store']);
        Route::put('/', [$controller, 'update']);
        Route::delete('/', [$controller, 'destroy']);
        Route::post('/reset', [$controller, 'reset']);
        Route::get('/export', [$controller, 'export']);
        Route::post('/import', [$controller, 'import']);
        Route::post('/drafts', [$controller, 'drafts'])->middleware('throttle:30,1');
        Route::get('/content', [$controller, 'content']);
        Route::put('/content', [$controller, 'saveContent']);
    });

    Route::get('/staff', [AdminSettingsController::class, 'rolesAndStaff']);
    Route::post('/staff', [AdminExtendedController::class, 'storeStaff']);
    Route::put('/staff/{id}', [AdminExtendedController::class, 'updateStaff']);
    Route::delete('/staff/{id}', [AdminExtendedController::class, 'deleteStaff']);
    Route::get('/roles', [AdminExtendedController::class, 'rolesList']);
    Route::post('/roles', [AdminExtendedController::class, 'storeRole']);
    Route::put('/roles/{id}', [AdminExtendedController::class, 'updateRole']);
    Route::delete('/roles/{id}', [AdminExtendedController::class, 'deleteRole']);

    // Central Module Registry & Addons Switchboard (Core — Always Enabled)
    Route::get('/modules', [AdminModuleController::class, 'index']);
    Route::post('/modules', [AdminModuleController::class, 'store']);
    Route::put('/modules/{key}', [AdminModuleController::class, 'update']);
    Route::delete('/modules/{key}', [AdminModuleController::class, 'destroy']);
    Route::get('/modules/logs', [AdminModuleController::class, 'logs']);
    Route::post('/modules/{key}/preview', [AdminModuleController::class, 'preview']);
    Route::post('/modules/{key}/toggle', [AdminModuleController::class, 'toggle']);

    Route::get('/addons', [AdminExtendedController::class, 'addonsOverview']);
    Route::post('/addons/{id}/toggle', [AdminExtendedController::class, 'toggleAddon']);
    Route::post('/refunds/{id}/status', [AdminExtendedController::class, 'updateRefundStatus']);
    Route::post('/affiliates/{id}/status', [AdminExtendedController::class, 'updateAffiliateUser'])->middleware('module:affiliate_system');

    Route::post('/system/clear-cache', [AdminSettingsController::class, 'clearCache']);
    Route::get('/system/migrations', [AdminSettingsController::class, 'migrationStatus']);
    Route::post('/system/migrations/run', [AdminSettingsController::class, 'runMigrations'])->middleware('throttle:3,1');

    // Admin AI Management Suite
    Route::prefix('ai')->middleware('module:ai')->group(function () {
        Route::get('/dashboard', [AdminAiDashboardController::class, 'dashboard']);
        Route::patch('/master-toggle', [AdminAiDashboardController::class, 'toggleMaster']);
        Route::get('/settings', [AdminAiDashboardController::class, 'getSettings']);
        Route::put('/settings', [AdminAiDashboardController::class, 'updateSettings']);
        Route::get('/logs', [AdminAiDashboardController::class, 'logs']);
        Route::get('/safety', [AdminAiDashboardController::class, 'safetyOverview']);

        Route::get('/providers', [AdminAiProviderController::class, 'index']);
        Route::post('/providers', [AdminAiProviderController::class, 'store']);
        Route::put('/providers/{id}', [AdminAiProviderController::class, 'update']);
        Route::delete('/providers/{id}', [AdminAiProviderController::class, 'destroy']);
        Route::post('/providers/{id}/test', [AdminAiProviderController::class, 'testConnection']);
        Route::post('/providers/{id}/discover-models', [AdminAiProviderController::class, 'discoverModels']);

        Route::get('/models', [AdminAiProviderController::class, 'listModels']);
        Route::post('/models', [AdminAiProviderController::class, 'storeModel']);
        Route::put('/models/{id}', [AdminAiProviderController::class, 'updateModel']);
        Route::delete('/models/{id}', [AdminAiProviderController::class, 'destroyModel']);

        Route::get('/features', [AdminAiFeatureController::class, 'index']);
        Route::put('/features/{featureKey}', [AdminAiFeatureController::class, 'update']);
        Route::get('/pricing', [AdminAiFeatureController::class, 'listPricing']);
        Route::put('/pricing/{modelId}', [AdminAiFeatureController::class, 'upsertPricing']);

        Route::get('/prompts', [AdminAiPromptController::class, 'index']);
        Route::post('/prompts/{templateId}/versions', [AdminAiPromptController::class, 'storeVersion']);
        Route::post('/prompts/{templateId}/versions/{versionId}/publish', [AdminAiPromptController::class, 'publishVersion']);
        Route::post('/prompts/{templateId}/versions/{versionId}/rollback', [AdminAiPromptController::class, 'rollbackVersion']);
        Route::post('/prompts/{templateId}/versions/{versionId}/test', [AdminAiPromptController::class, 'testVersion']);

        Route::prefix('reports')->middleware('module:ai.reports')->group(function () {
            Route::get('/', [AdminAiReportController::class, 'index']);
            Route::post('/generate', [AdminAiReportController::class, 'generate']);
            Route::get('/schema', [AdminAiReportController::class, 'listSchema']);
            Route::post('/schema/sync', [AdminAiReportController::class, 'syncSchema']);
            Route::get('/templates', [AdminAiReportController::class, 'listTemplates']);
            Route::post('/templates', [AdminAiReportController::class, 'storeTemplate']);
            Route::post('/templates/{id}/run', [AdminAiReportController::class, 'runTemplate']);
            Route::delete('/templates/{id}', [AdminAiReportController::class, 'destroyTemplate']);
            Route::get('/{uuid}/progress', [AdminAiReportController::class, 'progress']);
            Route::post('/{uuid}/cancel', [AdminAiReportController::class, 'cancel']);
            Route::post('/{uuid}/follow-up', [AdminAiReportController::class, 'followUp']);
            Route::patch('/{uuid}/bookmark', [AdminAiReportController::class, 'toggleBookmark']);
            Route::get('/{uuid}/export/pdf', [AdminAiReportController::class, 'exportPdf']);
            Route::get('/{uuid}/export/excel', [AdminAiReportController::class, 'exportExcel']);
            Route::get('/{uuid}', [AdminAiReportController::class, 'show']);
            Route::delete('/{uuid}', [AdminAiReportController::class, 'destroy']);
        });

        Route::prefix('conversations')->group(function () {
            Route::get('/', [AdminAiConversationController::class, 'index']);
            Route::get('/export', [AdminAiConversationController::class, 'export']);
            Route::get('/{uuid}', [AdminAiConversationController::class, 'show']);
            Route::delete('/{uuid}', [AdminAiConversationController::class, 'destroy']);
        });
    });
});
