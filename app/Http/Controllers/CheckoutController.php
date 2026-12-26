<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use App\Models\Category;
use App\Models\Cart;
use App\Models\Order;
use App\Models\Coupon;
use App\Models\CouponUsage;
use App\Models\Address;
use App\Models\Carrier;
use App\Models\CombinedOrder;
use App\Models\Country;
use App\Models\State;
use App\Models\City;
use App\Models\Area;
use App\Models\Product;
use App\Models\User;
use App\Models\Division;
use App\Models\District;
use App\Models\Zone;
use App\Models\CarrierRangePrice;
use App\Utility\EmailUtility;
use App\Utility\NotificationUtility;
use Illuminate\Support\Facades\DB;
use Session;
use Auth;
use Hash;
use Illuminate\Support\Facades\Validator;
use Mail;

class CheckoutController extends Controller
{

    public function __construct()
    {
        //
    }

    public function index(Request $request)
    {
        if(get_setting('guest_checkout_activation') == 0 && auth()->user() == null){
            return redirect()->route('user.login');
        }

        if(auth()->check() && !$request->user()->hasVerifiedEmail()){
            return redirect()->route('verification.notice');
        }

        $country_id = 0;
        $city_id = 0;
        $area_id=0;
        $address_id = 0;
        $shipping_info = array();

        if (auth()->check()) {
            $user_id = Auth::user()->id;
            $carts = Cart::where('user_id', $user_id)->active()->get();
            $addresses = Address::where('user_id', $user_id)->get();
            if(count($addresses)){
                $address = $addresses->toQuery()->first();
                $address_id = $address->id;
                $country_id = $address->country_id;
                $city_id = $address->city_id;
                $area_id = $address->area_id;
                $default_address =$addresses->toQuery()->where('set_default', 1)->first();
                if($default_address != null){
                    $address_id = $default_address->id;
                    $country_id = $default_address->country_id;
                    $city_id = $default_address->city_id;
                    $area_id = $default_address->area_id;
                }
            }
        }
        else {
            $temp_user_id = $request->session()->get('temp_user_id');
            $carts = ($temp_user_id != null) ? Cart::where('temp_user_id', $temp_user_id)->active()->get() : [];
        }

        $shipping_info['country_id'] = $country_id;
        $shipping_info['city_id'] = $city_id;
        $shipping_info['area_id'] = $area_id;
        $total = 0;
        $tax = 0;
        $shipping = 0;
        $subtotal = 0;
        $default_carrier_id = null;
        $default_shipping_type = 'home_delivery';

        if ($carts && count($carts) > 0) {
            $carts->toQuery()->update(['address_id' => $address_id]);
            $carts = $carts->fresh();

            $carrier_list = array();
            if (get_setting('shipping_type') == 'carrier_wise_shipping') {
                $default_shipping_type = 'carrier';
                $zone = getZoneIdFromShippingInfo($shipping_info);

                $carrier_query = Carrier::where('status', 1);
                $carrier_query->whereIn('id',function ($query) use ($zone) {
                    $query->select('carrier_id')->from('carrier_range_prices')
                        ->where('zone_id', $zone);
                })->orWhere('free_shipping', 1);
                $carrier_list = $carrier_query->get();

                if (count($carrier_list) > 0) {
                    $default_carrier_id = $carrier_list->toQuery()->first()->id;
                }
            }

            foreach ($carts as $key => $cartItem) {
                $product = Product::find($cartItem['product_id']);
                $tax += cart_product_tax($cartItem, $product, false) * $cartItem['quantity'];
                $subtotal += cart_product_price($cartItem, $product, false, false) * $cartItem['quantity'];

                if (get_setting('shipping_type') == 'carrier_wise_shipping') {
                    $cartItem['shipping_cost'] = $country_id != 0 ? getShippingCost($carts, $key, $shipping_info, $default_carrier_id) : 0;
                } else {
                    $cartItem['shipping_cost'] = getShippingCost($carts, $key, $shipping_info);
                }
                $cartItem['shipping_type'] = $default_shipping_type;
                $cartItem['carrier_id'] = $default_carrier_id;
                $shipping += $cartItem['shipping_cost'];
                $cartItem->save();
            }
            $total = $subtotal + $tax + $shipping;

            $carts = $carts->fresh();

            return view('frontend.checkout', compact('carts', 'address_id', 'total', 'carrier_list', 'shipping_info'));
        }
        flash(translate('Please Select cart items to Proceed'))->error();
        return back();
    }

    /**
     * Saudi Arabia delivery zones metadata (covered cities, transit time, icon).
     */
    protected function getSaudiZonesMetadata(): array
    {
        return [
            'Central Region (Riyadh)' => [
                'transit' => '1–2 Business Days',
                'cities'  => ['Riyadh', 'Al-Kharj', 'Diriyah', 'Al-Majma\'ah', 'Buraidah', 'Unaizah', 'Al-Dawadmi'],
                'badge'   => 'Express',
            ],
            'Western Region (Jeddah & Makkah)' => [
                'transit' => '2–3 Business Days',
                'cities'  => ['Jeddah', 'Makkah', 'Madinah', 'Taif', 'Yanbu', 'Rabigh'],
                'badge'   => 'Fast',
            ],
            'Eastern Province (Dammam & Khobar)' => [
                'transit' => '2–3 Business Days',
                'cities'  => ['Dammam', 'Al Khobar', 'Dhahran', 'Jubail', 'Al-Ahsa (Hofuf)', 'Qatif', 'Hafr Al-Batin'],
                'badge'   => 'Fast',
            ],
            'Southern Region (Asir, Jazan & Najran)' => [
                'transit' => '3–4 Business Days',
                'cities'  => ['Abha', 'Khamis Mushayt', 'Jazan', 'Najran', 'Al-Baha', 'Bisha'],
                'badge'   => 'Standard',
            ],
            'Northern Region (Tabuk, Hail & Al-Jouf)' => [
                'transit' => '3–4 Business Days',
                'cities'  => ['Tabuk', 'Hail', 'Sakaka', 'Arar', 'Qurayyat'],
                'badge'   => 'Standard',
            ],
        ];
    }

    /**
     * Arabic labels for the 13 official Saudi Arabia regions (provinces).
     */
    protected function getKsaStateArabicNames(): array
    {
        return [
            'Riyadh Region'           => 'منطقة الرياض',
            'Al-Qassim Region'        => 'منطقة القصيم',
            'Makkah Region'           => 'منطقة مكة المكرمة',
            'Al-Madinah Region'       => 'منطقة المدينة المنورة',
            'Eastern Province'        => 'المنطقة الشرقية',
            'Asir Region'             => 'منطقة عسير',
            'Jazan Region'            => 'منطقة جازان',
            'Najran Region'           => 'منطقة نجران',
            'Al-Baha Region'          => 'منطقة الباحة',
            'Tabuk Region'            => 'منطقة تبوك',
            'Hail Region'             => 'منطقة حائل',
            'Al-Jouf Region'          => 'منطقة الجوف',
            'Northern Borders Region' => 'منطقة الحدود الشمالية',
        ];
    }

    /**
     * Default 5-digit Saudi Postal Code suggestions per city.
     */
    protected function getKsaPostalCodeMap(): array
    {
        return [
            'Riyadh'          => '12211',
            'Al-Kharj'        => '16278',
            'Diriyah'         => '13711',
            'Al-Majma\'ah'    => '15362',
            'Al-Dawadmi'      => '17461',
            'Buraidah'        => '52361',
            'Unaizah'         => '56433',
            'Ar Rass'         => '58883',
            'Jeddah'          => '23432',
            'Makkah'          => '24231',
            'Taif'            => '26513',
            'Rabigh'          => '25755',
            'Madinah'         => '42311',
            'Yanbu'           => '46421',
            'Al-Ula'          => '43511',
            'Dammam'          => '32241',
            'Al Khobar'       => '34424',
            'Dhahran'         => '34464',
            'Jubail'          => '35514',
            'Al-Ahsa (Hofuf)' => '36361',
            'Qatif'           => '32654',
            'Hafr Al-Batin'   => '39951',
            'Abha'            => '62521',
            'Khamis Mushayt'  => '62461',
            'Bisha'           => '67713',
            'Jazan'           => '82723',
            'Sabya'           => '85322',
            'Najran'          => '66241',
            'Al-Baha'         => '65511',
            'Tabuk'           => '47311',
            'Hail'            => '55421',
            'Sakaka'          => '72341',
            'Qurayyat'        => '77451',
            'Arar'            => '73311',
        ];
    }

    /**
     * Resolve active Saudi delivery zone ID for a given city_id via areas -> zone_area.
     */
    protected function resolveZoneIdForCity(int $cityId): ?int
    {
        $zoneId = DB::table('zone_area')
            ->join('areas', 'areas.id', '=', 'zone_area.area_id')
            ->join('zones', 'zones.id', '=', 'zone_area.zone_id')
            ->where('areas.city_id', $cityId)
            ->where('areas.status', 1)
            ->where('zones.status', 1)
            ->value('zone_area.zone_id');

        return $zoneId ? (int) $zoneId : null;
    }

    /**
     * AJAX: Return active Saudi cities for a given region (state_id), localized for current locale.
     */
    public function getKsaCities(Request $request, $stateId)
    {
        $locale = app()->getLocale();
        $postalMap = $this->getKsaPostalCodeMap();

        $cities = City::where('state_id', (int) $stateId)
            ->where('status', 1)
            ->with('city_translations')
            ->orderBy('id')
            ->get();

        $cityIds = $cities->pluck('id')->all();
        $cityZoneLookup = [];
        if (!empty($cityIds)) {
            $rows = DB::table('zone_area')
                ->join('areas', 'areas.id', '=', 'zone_area.area_id')
                ->join('zones', 'zones.id', '=', 'zone_area.zone_id')
                ->whereIn('areas.city_id', $cityIds)
                ->where('areas.status', 1)
                ->where('zones.status', 1)
                ->select('areas.city_id', DB::raw('MIN(zone_area.zone_id) as zone_id'))
                ->groupBy('areas.city_id')
                ->get();
            foreach ($rows as $row) {
                $cityZoneLookup[(int) $row->city_id] = (int) $row->zone_id;
            }
        }

        $payload = $cities->map(function ($city) use ($locale, $postalMap, $cityZoneLookup) {
            $tr = $city->city_translations->firstWhere('lang', $locale);
            return [
                'id'          => (int) $city->id,
                'name'        => $tr ? $tr->name : $city->name,
                'raw_name'    => $city->name,
                'state_id'    => (int) $city->state_id,
                'zone_id'     => $cityZoneLookup[(int) $city->id] ?? null,
                'postal_code' => $postalMap[$city->name] ?? '',
            ];
        })->values();

        return response()->json([
            'cities' => $payload,
        ]);
    }

    /**
     * AJAX: Return active Saudi districts (areas) for a given city_id, localized for current locale.
     */
    public function getKsaDistricts(Request $request, $cityId)
    {
        $locale = app()->getLocale();
        $city = City::find((int) $cityId);
        $postalMap = $this->getKsaPostalCodeMap();

        $areas = Area::where('city_id', (int) $cityId)
            ->where('status', 1)
            ->with('area_translations')
            ->orderBy('id')
            ->get();

        $payload = $areas->map(function ($area) use ($locale) {
            $tr = $area->area_translations->firstWhere('lang', $locale);
            return [
                'id'       => (int) $area->id,
                'name'     => $tr ? $tr->name : $area->name,
                'raw_name' => $area->name,
            ];
        })->values();

        return response()->json([
            'districts'   => $payload,
            'zone_id'     => $this->resolveZoneIdForCity((int) $cityId),
            'postal_code' => $city ? ($postalMap[$city->name] ?? '') : '',
        ]);
    }

    /**
     * Normalize a Saudi Arabia phone number to +966XXXXXXXXX format.
     */
    protected function normalizeSaudiPhone(?string $phone): string
    {
        $digits = preg_replace('/\D+/', '', (string) $phone);
        if (empty($digits)) {
            return '';
        }
        if (strpos($digits, '00966') === 0) {
            $digits = substr($digits, 5);
        } elseif (strpos($digits, '966') === 0) {
            $digits = substr($digits, 3);
        } elseif (strpos($digits, '0') === 0) {
            $digits = substr($digits, 1);
        }
        return '+966' . $digits;
    }

    //check the selected payment gateway and redirect to that controller accordingly
    public function checkout(Request $request)
    {
        if ($request->payment_option == null) {
            flash(translate('Please select a payment method to proceed.'))->warning();
            return redirect()->route('checkout.single_page_checkout');
        }

        // Normalize Saudi phone number & national address if provided
        if ($request->filled('phone')) {
            $request->merge(['phone' => $this->normalizeSaudiPhone($request->input('phone'))]);
        }
        if ($request->filled('national_address')) {
            $cleanNat = strtoupper(preg_replace('/\s+/', '', (string) $request->input('national_address')));
            $request->merge(['national_address' => $cleanNat]);
        }

        // Handle both authenticated and guest users
        if (auth()->check()) {
            $user = auth()->user();
            $carts = Cart::where('user_id', $user->id)->active()->get();
        } else {
            // Guest checkout - get carts by temp_user_id
            $temp_user_id = $request->session()->get('temp_user_id');
            $carts = ($temp_user_id != null) ? Cart::where('temp_user_id', $temp_user_id)->active()->get() : collect();
        }

        if ($carts->isEmpty()) {
            flash(translate('Your cart is empty'))->warning();
            return redirect()->route('home');
        }

        $saudiCountry = Country::where('code', 'SA')->orWhere('name', 'Saudi Arabia')->first();
        $saudiCountryId = $saudiCountry ? $saudiCountry->id : 191;
        if (!$request->filled('country_id')) {
            $request->merge(['country_id' => $saudiCountryId]);
        }

        // Resolve whether using a saved address or a new/guest address
        $selectedSavedAddress = null;
        if (auth()->check() && $request->input('address_option') === 'saved' && $request->filled('address_id')) {
            $selectedSavedAddress = Address::where('id', (int) $request->input('address_id'))
                ->where('user_id', auth()->id())
                ->first();
        }

        if ($selectedSavedAddress) {
            foreach ($carts as $cart) {
                $cart->address_id = $selectedSavedAddress->id;
                $cart->save();
            }
        } else {
            // Clear any stale cart address_id so OrderController uses the submitted form fields
            foreach ($carts as $cart) {
                if ($cart->address_id !== null) {
                    $cart->address_id = null;
                    $cart->save();
                }
            }

            $hasCity = $request->filled('city_id') || $request->filled('city');
            $hasDistrict = ($request->filled('area_id') && $request->input('area_id') !== 'other') || $request->filled('district');

            if (!$request->filled('name') || !$request->filled('phone') || !$hasCity || !$hasDistrict || !$request->filled('address')) {
                flash(translate('Please fill in all required shipping information.'))->warning();
                return redirect()->route('checkout.single_page_checkout')->withInput();
            }

            // Optionally save new Saudi address to authenticated user's address book
            if (auth()->check() && $request->boolean('save_address')) {
                $newAddress = new Address();
                $newAddress->user_id = auth()->id();
                $newAddress->country_id = (int) $request->input('country_id', $saudiCountryId);
                $newAddress->state_id = $request->filled('state_id') ? (int) $request->input('state_id') : null;
                $newAddress->city_id = $request->filled('city_id') ? (int) $request->input('city_id') : null;
                $newAddress->area_id = ($request->filled('area_id') && is_numeric($request->input('area_id')))
                    ? (int) $request->input('area_id')
                    : null;
                $newAddress->address = trim((string) $request->input('address'));
                $newAddress->postal_code = $request->input('postal_code');
                $newAddress->phone = $request->input('phone');
                $newAddress->set_default = Address::where('user_id', auth()->id())->count() === 0 ? 1 : 0;
                $newAddress->save();
            }
        }

        // Update shipping costs based on selected Saudi delivery zone (or resolved from city) before creating order
        $deliveryOption = $request->input('deliveryOption') ?? $request->input('delivery_option');
        if (!$deliveryOption) {
            $fallbackCityId = $selectedSavedAddress
                ? ($selectedSavedAddress->city_id ?? null)
                : ($request->filled('city_id') ? (int) $request->input('city_id') : null);
            if ($fallbackCityId) {
                $resolvedZoneId = $this->resolveZoneIdForCity((int) $fallbackCityId);
                if ($resolvedZoneId) {
                    $deliveryOption = 'zone_' . $resolvedZoneId;
                    $request->merge(['deliveryOption' => $deliveryOption]);
                }
            }
        }
        if ($deliveryOption) {
            $zone = null;
            if (strpos($deliveryOption, 'zone_') === 0) {
                $zoneId = str_replace('zone_', '', $deliveryOption);
                $zone = Zone::where('status', 1)->find($zoneId);
            }

            $shipping_cost = 0;
            if ($zone) {
                $shipping_cost = (float) (CarrierRangePrice::leftJoin('zones', 'zones.id', 'carrier_range_prices.zone_id')
                    ->where('carrier_range_prices.zone_id', $zone->id)
                    ->where('zones.status', 1)
                    ->value('carrier_range_prices.price') ?? 0);
            }

            $total_items = $carts->count();
            if ($total_items > 0) {
                $shipping_cost_per_item = $shipping_cost / $total_items;
                foreach ($carts as $cart) {
                    $cart->shipping_cost = $shipping_cost_per_item;
                    $cart->shipping_type = 'home_delivery';
                    $cart->save();
                }
            }
        }

        // Minimum order amount check
        if (get_setting('minimum_order_amount_check') == 1) {
            $subtotal = 0;
            foreach ($carts as $key => $cartItem) {
                $product = Product::find($cartItem['product_id']);
                $subtotal += cart_product_price($cartItem, $product, false, false) * $cartItem['quantity'];
            }
            if ($subtotal < get_setting('minimum_order_amount')) {
                flash(translate('Your order amount is less than the minimum order amount'))->warning();
                return redirect()->route('home');
            }
        }

        (new OrderController)->store($request);

        if (count($carts) > 0) {
            $carts->toQuery()->delete();
        }

        $request->session()->put('payment_type', 'cart_payment');

        $data['combined_order_id'] = $request->session()->get('combined_order_id');
        $data['payment_method'] = $request->payment_option;
        $request->session()->put('payment_data', $data);

        if ($request->session()->get('combined_order_id') != null) {
            // Online payment (MyFatoorah, Tap, etc.), wallet and cash on delivery
            $decorator = __NAMESPACE__ . '\\Payment\\' . str_replace(' ', '', ucwords(str_replace('_', ' ', $request->payment_option))) . "Controller";
            if (class_exists($decorator)) {
                return (new $decorator)->pay($request);
            } else {
                // Offline / Manual payment (e.g., Saudi Bank Transfer)
                $combined_order = CombinedOrder::findOrFail($request->session()->get('combined_order_id'));
                $manual_payment_data = array(
                    'name'   => $request->payment_option,
                    'amount' => $combined_order->grand_total,
                    'trx_id' => $request->trx_id,
                    'photo'  => $request->photo
                );
                foreach ($combined_order->orders as $order) {
                    $order->manual_payment = 1;
                    $order->manual_payment_data = json_encode($manual_payment_data);
                    $order->save();
                }
                flash(translate('Your order has been placed successfully.'))->success();
                return redirect()->route('order_confirmed');
            }
        }
    }

    public function single_page_checkout(Request $request)
    {
        if (get_setting('guest_checkout_activation') == 0 && auth()->user() == null) {
            return redirect()->route('user.login');
        }

        if (auth()->check() && !$request->user()->hasVerifiedEmail()) {
            return redirect()->route('verification.notice');
        }

        if (Auth::check()) {
            $user_id = Auth::user()->id;
            $carts = Cart::where('user_id', $user_id)->active()->get();
        } else {
            $temp_user_id = $request->session()->get('temp_user_id');
            $carts = ($temp_user_id != null) ? Cart::where('temp_user_id', $temp_user_id)->active()->get() : collect();
        }

        if ($carts->isEmpty()) {
            flash(translate('Please add items to your cart to proceed to checkout'))->error();
            return redirect()->route('home');
        }

        // Load Saudi Arabia country dynamically
        $saudiCountry = Country::where('code', 'SA')->orWhere('name', 'Saudi Arabia')->first();
        $saudiCountryId = $saudiCountry ? (int) $saudiCountry->id : 191;

        // Load active Saudi Arabia delivery zones and their SAR shipping prices
        $zones = Zone::where('status', 1)->with(['parentZone', 'areas.city.city_translations', 'carrier_range_prices'])->get();
        $zoneShippingPrices = [];
        foreach ($zones as $z) {
            $price = $z->carrier_range_prices->first()->price ?? 0;
            $zoneShippingPrices[$z->id] = (float) $price;
        }

        // Load active Saudi regions (states) and build DB-driven city -> zone map
        $locale = app()->getLocale();
        $saudiStates = State::where('country_id', $saudiCountryId)
            ->where('status', 1)
            ->orderBy('id')
            ->get();
        $ksaStateArabicNames = $this->getKsaStateArabicNames();
        $ksaPostalMap = $this->getKsaPostalCodeMap();

        $cityZoneRows = DB::table('zone_area')
            ->join('areas', 'areas.id', '=', 'zone_area.area_id')
            ->join('zones', 'zones.id', '=', 'zone_area.zone_id')
            ->where('areas.status', 1)
            ->where('zones.status', 1)
            ->select('areas.city_id', DB::raw('MIN(zone_area.zone_id) as zone_id'))
            ->groupBy('areas.city_id')
            ->get();
        $cityZoneMap = [];
        foreach ($cityZoneRows as $row) {
            $cityZoneMap[(int) $row->city_id] = (int) $row->zone_id;
        }

        // Build DB-driven city lists per zone for Step 2 zone cards
        $saudiZonesMeta = $this->getSaudiZonesMetadata();
        $zoneCitiesDisplay = [];
        foreach ($zones as $z) {
            $dbCities = $z->areas
                ->pluck('city')
                ->filter()
                ->unique('id')
                ->map(function ($c) use ($locale) {
                    $tr = $c->city_translations->firstWhere('lang', $locale);
                    return $tr ? $tr->name : $c->name;
                })
                ->values()
                ->all();

            if (!empty($dbCities)) {
                $zoneCitiesDisplay[$z->id] = $dbCities;
            } else {
                $zoneCitiesDisplay[$z->id] = $saudiZonesMeta[$z->name]['cities'] ?? [];
            }
        }

        // Build Quick-Pick popular Saudi cities from DB
        $popularNames = ['Riyadh', 'Jeddah', 'Dammam', 'Makkah', 'Madinah', 'Al Khobar'];
        $popularCityModels = City::where('country_id', $saudiCountryId)
            ->where('status', 1)
            ->whereIn('name', $popularNames)
            ->with('city_translations')
            ->get()
            ->keyBy('name');

        $quickPickCities = [];
        foreach ($popularNames as $pName) {
            $c = $popularCityModels->get($pName);
            if ($c) {
                $tr = $c->city_translations->firstWhere('lang', $locale);
                $quickPickCities[] = [
                    'id'          => (int) $c->id,
                    'name'        => $tr ? $tr->name : $c->name,
                    'raw_name'    => $c->name,
                    'state_id'    => (int) $c->state_id,
                    'zone_id'     => $cityZoneMap[(int) $c->id] ?? null,
                    'postal_code' => $ksaPostalMap[$c->name] ?? '',
                ];
            }
        }

        // Load all saved addresses for authenticated user
        $savedAddresses = collect();
        $defaultAddress = null;
        if (Auth::check()) {
            $savedAddresses = Auth::user()->addresses()
                ->with(['state', 'city.city_translations', 'area.area_translations'])
                ->orderByDesc('set_default')
                ->orderByDesc('id')
                ->get();
            $defaultAddress = $savedAddresses->first();
        }

        // Determine initial State, City, District, and matching Saudi Delivery Zone
        $initialStateId = old('state_id')
            ?: ($defaultAddress && $defaultAddress->state_id ? $defaultAddress->state_id : optional($saudiStates->first())->id);

        $initialCities = $initialStateId
            ? City::where('state_id', $initialStateId)->where('status', 1)->with('city_translations')->orderBy('id')->get()
            : collect();

        $initialCityId = old('city_id')
            ?: ($defaultAddress && $defaultAddress->city_id && $initialCities->contains('id', $defaultAddress->city_id)
                ? $defaultAddress->city_id
                : optional($initialCities->first())->id);

        $initialDistricts = $initialCityId
            ? Area::where('city_id', $initialCityId)->where('status', 1)->with('area_translations')->orderBy('id')->get()
            : collect();

        $initialAreaId = old('area_id')
            ?: ($defaultAddress && $defaultAddress->area_id ? $defaultAddress->area_id : null);

        $firstZone = $zones->whereNull('parent_zone_id')->first() ?? $zones->first();
        $selectedZoneId = ($initialCityId && isset($cityZoneMap[(int) $initialCityId]))
            ? $cityZoneMap[(int) $initialCityId]
            : ($firstZone ? $firstZone->id : null);
        $initialZoneShipping = $selectedZoneId ? ($zoneShippingPrices[$selectedZoneId] ?? 0) : 0;

        $total = 0;
        $tax = 0;
        $shipping = 0;
        $subtotal = 0;
        $cartCount = max(1, $carts->count());

        foreach ($carts as $key => $cartItem) {
            $product = Product::find($cartItem['product_id']);
            if (!$product) {
                continue;
            }
            $tax += cart_product_tax($cartItem, $product, false) * $cartItem['quantity'];
            $subtotal += cart_product_price($cartItem, $product, false, false) * $cartItem['quantity'];

            $cartItem['shipping_type'] = 'home_delivery';
            $cartItem['shipping_cost'] = $selectedZoneId ? ($initialZoneShipping / $cartCount) : getShippingCost($carts, $key);
            $shipping += $cartItem['shipping_cost'];
            $cartItem->save();
        }

        $total = $subtotal + $tax + $shipping;

        // Active KSA payment methods from admin payment_methods & business_settings
        $activePaymentMethods = [
            'myfatoorah'    => (bool) \App\Models\PaymentMethod::where('name', 'myfatoorah')->where('active', 1)->exists(),
            'tap'           => (bool) \App\Models\PaymentMethod::where('name', 'tap')->where('active', 1)->exists(),
            'bank_transfer' => (bool) \App\Models\PaymentMethod::where('name', 'bank_transfer')->where('active', 1)->exists(),
            'cash_payment'  => get_setting('cash_payment') == 1,
        ];

        // Active KSA shipping providers from admin KSA shipping settings
        $activeShippingProviders = [];
        if (get_setting('shipping_provider_smsa_active') == 1) {
            $activeShippingProviders[] = [
                'code' => 'smsa',
                'name' => 'SMSA Express (KSA)',
                'desc' => translate('Door-to-door express courier across Saudi Arabia'),
            ];
        }
        if (get_setting('shipping_provider_aramex_active') == 1) {
            $activeShippingProviders[] = [
                'code' => 'aramex',
                'name' => 'Aramex Express (KSA)',
                'desc' => translate('Fast Kingdom-wide & GCC commercial delivery'),
            ];
        }
        if (get_setting('shipping_provider_local_ksa_active') == 1) {
            $activeShippingProviders[] = [
                'code' => 'local_ksa',
                'name' => env('LOCAL_KSA_DELIVERY_LABEL', 'ecomerceNext Fleet Express (KSA)'),
                'desc' => translate('Direct warehouse dispatch for workshops & B2B orders'),
            ];
        }

        return view('frontend.payment_select_new', compact(
            'carts',
            'total',
            'defaultAddress',
            'savedAddresses',
            'saudiCountryId',
            'saudiStates',
            'ksaStateArabicNames',
            'ksaPostalMap',
            'initialStateId',
            'initialCityId',
            'initialAreaId',
            'initialCities',
            'initialDistricts',
            'quickPickCities',
            'cityZoneMap',
            'zoneCitiesDisplay',
            'zones',
            'zoneShippingPrices',
            'saudiZonesMeta',
            'selectedZoneId',
            'activePaymentMethods',
            'activeShippingProviders'
        ));
    }

    public function shipment(Request $request)
    {
        $shipping_cost = 0;
        $zone = null;
        $zoneName = null;
        $isSubZone = false;

        if ($request->has('delivery_option')) {
            $deliveryOption = $request->input('delivery_option');
            if (strpos($deliveryOption, 'zone_') === 0) {
                $zoneId = str_replace('zone_', '', $deliveryOption);
                $zone = Zone::where('status', 1)->find($zoneId);
                if ($zone) {
                    $zoneName = $zone->name;
                    $isSubZone = $zone->parent_zone_id !== null;
                }
            }
        }

        if ($zone) {
            $shipping_cost = (float) (CarrierRangePrice::leftJoin('zones', 'zones.id', 'carrier_range_prices.zone_id')
                ->where('carrier_range_prices.zone_id', $zone->id)
                ->where('zones.status', 1)
                ->value('carrier_range_prices.price') ?? 0);
        }

        if (Auth::check()) {
            $carts = Cart::where('user_id', Auth::id())->active()->get();
        } else {
            $temp_user_id = $request->session()->get('temp_user_id');
            $carts = ($temp_user_id != null) ? Cart::where('temp_user_id', $temp_user_id)->active()->get() : collect();
        }

        $total_item = max(1, $carts->count());
        $subtotal = 0;
        $tax = 0;
        $coupon_discount = 0;

        foreach ($carts as $cart) {
            $cart['shipping_cost'] = $shipping_cost / $total_item;
            $cart['shipping_type'] = 'home_delivery';
            $cart->save();

            $product = Product::find($cart->product_id);
            if ($product) {
                $subtotal += (float) cart_product_price($cart, $product, false, false) * (int) $cart->quantity;
                $tax += (float) cart_product_tax($cart, $product, false) * (int) $cart->quantity;
            }
            $coupon_discount += (float) ($cart->discount ?? 0);
        }

        $grand_total = max(0, $subtotal + $tax + $shipping_cost - $coupon_discount);

        $coupon = '';
        $returnHTML = view('frontend.partials.cart_summary', compact('coupon', 'carts'))->render();

        return response()->json([
            'html'                    => $returnHTML,
            'shipping_cost'           => $shipping_cost,
            'formatted_shipping_cost' => single_price($shipping_cost),
            'grand_total'             => $grand_total,
            'formatted_grand_total'   => single_price($grand_total),
            'zone_id'                 => $zone ? $zone->id : null,
            'zone_name'               => $zoneName,
            'is_sub_zone'             => $isSubZone,
            'advanced_payment'        => false,
        ]);
    }

    /**
     * KSA Payment Gateway Sandbox (used when live MyFatoorah / Tap keys are not configured in .env)
     */
    public function ksaPaymentSandbox(string $gateway)
    {
        $combined_order_id = Session::get('combined_order_id');
        if (!$combined_order_id) {
            flash(translate('No pending order found for payment.'))->warning();
            return redirect()->route('home');
        }

        $combined_order = CombinedOrder::with('orders')->findOrFail($combined_order_id);
        $gatewayInfo = $gateway === 'tap'
            ? [
                'code'    => 'tap',
                'name'    => 'Tap Payments (KSA)',
                'methods' => ['Apple Pay', 'STC Pay', 'mada', 'Visa / Mastercard'],
            ]
            : [
                'code'    => 'myfatoorah',
                'name'    => 'MyFatoorah (KSA)',
                'methods' => ['mada Debit Card', 'Visa', 'Mastercard'],
            ];

        return view('frontend.ksa_payment_sandbox', compact('combined_order', 'gatewayInfo'));
    }

    public function ksaPaymentSandboxConfirm(Request $request, string $gateway)
    {
        $combined_order_id = Session::get('combined_order_id');
        if (!$combined_order_id) {
            flash(translate('Order session expired.'))->error();
            return redirect()->route('home');
        }

        if ($request->input('action') === 'cancel') {
            flash(translate('Payment was cancelled. Your order is saved as unpaid.'))->warning();
            return redirect()->route('order_confirmed');
        }

        $paymentDetails = json_encode([
            'gateway'        => $gateway,
            'mode'           => 'ksa_sandbox',
            'card_brand'     => $request->input('card_brand', 'mada'),
            'transaction_id' => strtoupper($gateway) . '-KSA-' . date('YmdHis') . '-' . rand(1000, 9999),
            'currency'       => base_currency_code(),
            'status'         => 'PAID',
            'paid_at'        => now()->toDateTimeString(),
        ]);

        return $this->checkout_done($combined_order_id, $paymentDetails);
    }
    
    public function store_shipping_payment(Request $request)
    {
        $amount = $request->input('amount');
        $delivery_option = $request->input('delivery_option');
        
        // Store shipping payment info in session
        $request->session()->put('shipping_fee_payment', [
            'amount' => $amount,
            'delivery_option' => $delivery_option,
            'payment_method' => 'bkash',
            'status' => 'pending'
        ]);
        
        // Store order form data in session for auto-completion after payment
        $orderFormData = $request->except(['amount', 'delivery_option', '_token']);
        $request->session()->put('pending_order_data', $orderFormData);
        
        // Redirect to Bkash payment
        $payment_data = [
            'amount' => $amount,
            'payment_method' => 'bkash',
            'payment_type' => 'shipping_fee'
        ];
        
        $request->session()->put('payment_type', 'shipping_fee_payment');
        $request->session()->put('payment_data', $payment_data);
        
        // Use Bkash controller to get payment URL
        $decorator = __NAMESPACE__ . '\\Payment\\BkashController';
        if (class_exists($decorator)) {
            $bkashController = new $decorator;
            
            // Get token and amount
            Session::forget('bkash_token');
            Session::put('bkash_token', $bkashController->getToken());
            Session::put('amount', $amount);
            
            // Create payment and get URL
            $requestbody = array(
                'mode' => '0011',
                'payerReference' => ' ',
                'callbackURL' => route('bkash.callback'),
                'amount' => $amount,
                'currency' => 'BDT',
                'intent' => 'sale',
                'merchantInvoiceNumber' => "Inv" . Date('YmdH') . rand(1000, 10000)
            );
            $requestbodyJson = json_encode($requestbody);

            $header = array(
                'Content-Type:application/json',
                'Authorization:' . Session::get('bkash_token'),
                'X-APP-Key:' . env('BKASH_CHECKOUT_APP_KEY')
            );

            $base_url = "https://tokenized.pay.bka.sh/v1.2.0-beta/tokenized/";
            $url = curl_init($base_url . 'checkout/create');
            curl_setopt($url, CURLOPT_HTTPHEADER, $header);
            curl_setopt($url, CURLOPT_CUSTOMREQUEST, "POST");
            curl_setopt($url, CURLOPT_RETURNTRANSFER, true);
            curl_setopt($url, CURLOPT_POSTFIELDS, $requestbodyJson);
            curl_setopt($url, CURLOPT_FOLLOWLOCATION, 1);
            curl_setopt($url, CURLOPT_IPRESOLVE, CURL_IPRESOLVE_V4);
            $resultdata = curl_exec($url);
            curl_close($url);
            
            $result = json_decode($resultdata);
            
            if (isset($result->bkashURL)) {
                return response()->json([
                    'success' => true,
                    'redirect' => $result->bkashURL,
                    'payment_url' => $result->bkashURL
                ]);
            } else {
                return response()->json([
                    'success' => false,
                    'message' => translate('Failed to initialize Bkash payment. Please try again.')
                ]);
            }
        } else {
            return response()->json([
                'success' => false,
                'message' => translate('Bkash payment gateway is not available')
            ]);
        }
    }
    
    public function shipping_fee_payment_done($payment_data, $payment_details)
    {
        // Mark shipping fee as paid in session
        Session::put('shipping_fee_payment.status', 'paid');
        Session::put('shipping_fee_payment.payment_details', $payment_details);
        
        // Get stored order form data
        $pendingOrderData = Session::get('pending_order_data');
        
        if ($pendingOrderData) {
            // Create a request object from stored data
            $pendingOrderData['payment_option'] = 'cash_on_delivery'; // Set COD as payment method
            $request = Request::create(route('payment.checkout'), 'POST', $pendingOrderData);
            
            // Set the session on the request object so OrderController can use it
            $request->setLaravelSession(app('session.store'));
            
            // Handle both authenticated and guest users
            if (auth()->check()) {
                $user = auth()->user();
                $carts = \App\Models\Cart::where('user_id', $user->id)->active()->get();
            } else {
                $temp_user_id = Session::get('temp_user_id');
                $carts = ($temp_user_id != null) ? \App\Models\Cart::where('temp_user_id', $temp_user_id)->active()->get() : collect();
            }
            
            if ($carts->isNotEmpty()) {
                // Create the order
                (new \App\Http\Controllers\OrderController)->store($request);
                
                // Get the combined order ID
                $combined_order_id = Session::get('combined_order_id');
                
                if ($combined_order_id) {
                    // Mark shipping fee payment in order
                    $combined_order = \App\Models\CombinedOrder::find($combined_order_id);
                    if ($combined_order) {
                        foreach ($combined_order->orders as $order) {
                            // Store shipping fee payment details in order
                            $orderPaymentDetails = json_decode($order->payment_details, true) ?? [];
                            $orderPaymentDetails['shipping_fee_paid'] = true;
                            $orderPaymentDetails['shipping_fee_payment_details'] = $payment_details;
                            $order->payment_details = json_encode($orderPaymentDetails);

                            // Add shipping fee to total_paid
                            $shippingFee = 0;
                            if (is_array($payment_details)) {
                                $shippingFee = isset($payment_details['amount']) ? floatval($payment_details['amount']) : 0;
                            } elseif (is_string($payment_details)) {
                                $decoded = json_decode($payment_details, true);
                                $shippingFee = isset($decoded['amount']) ? floatval($decoded['amount']) : 0;
                            }
                            $order->total_paid = floatval($order->total_paid) + $shippingFee;

                            $order->save();
                        }
                    }
                    
                    // Clear pending order data
                    Session::forget('pending_order_data');
                    
                    // Redirect to order confirmation
                    return redirect()->route('order_confirmed');
                }
            }
        }
        
        // If auto-completion failed, redirect back to checkout page with success parameter
        return redirect()->route('checkout.single_page_checkout', ['shipping_payment' => 'success']);
    }

    public function createUser($guest_shipping_info)
    {
        // $validator = Validator::make($guest_shipping_info, [
        //     'name' => 'required|string|max:255',
        //     'email' => 'required|email|unique:users|max:255',
        //     'phone' => 'required|max:12',
        //     'address' => 'required|max:255',
        //     'country_id' => 'required|Integer',
        //     'state_id' => get_setting('has_state') == 1 ? 'required|integer' : 'nullable|integer',
        //     'city_id' => 'required|Integer',
        //     'area_id'  => 'nullable|integer'
        // ]);

        // if ($validator->fails()) {
        //     return $validator->errors();
        // }

        $success = 1;
        $password = substr(hash('sha512', rand()), 0, 8);
        $isEmailVerificationEnabled = get_setting('email_verification');

        // User Create
        $user = new User();
        $user->name = $guest_shipping_info['name'];
        $user->email = $guest_shipping_info['email'];
        $user->phone = addon_is_activated('otp_system') ? '+'.$guest_shipping_info['country_code'].$guest_shipping_info['phone'] : null;
        $user->password = Hash::make($password);
        $user->email_verified_at = $isEmailVerificationEnabled != 1 ? date('Y-m-d H:m:s') : null;
        $user->save();

        // Guest Account Opening and verification(if activated) eamil send
        try {
            EmailUtility::customer_registration_email('registration_from_system_email_to_customer', $user, $password);
        } catch (\Exception $e) {
            $success = 0;
            $user->delete();
        }

        if($success == 0){
            return $success;
        }

        // Sending email verification Notification
        if($isEmailVerificationEnabled == 1){
            EmailUtility::email_verification($user, 'customer');
        }

        // Customer Account Opening Email to Admin
        if ((get_email_template_data('customer_reg_email_to_admin', 'status') == 1)) {
            try {
                EmailUtility::customer_registration_email('customer_reg_email_to_admin', $user, null);
            } catch (\Exception $e) {}
        }

        // User Address Create
        $address = new Address;
        $address->user_id       = $user->id;
        $address->address       = $guest_shipping_info['address'];
        $address->country_id    = $guest_shipping_info['country_id'];
        $address->state_id      = $guest_shipping_info['state_id'] ?? null;
        $address->city_id       = $guest_shipping_info['city_id'];
        $address->postal_code   = $guest_shipping_info['postal_code'];
        $address->area_id       = $guest_shipping_info['area_id'] ?? null;
        $address->phone         = '+'.$guest_shipping_info['country_code'].$guest_shipping_info['phone'];
        $address->longitude     = isset($guest_shipping_info['longitude']) ? $guest_shipping_info['longitude'] : null;
        $address->latitude      = isset($guest_shipping_info['latitude']) ? $guest_shipping_info['latitude'] : null;
        $address->save();

        $carts = Cart::where('temp_user_id', session('temp_user_id'))->get();
        $carts->toQuery()->update([
                'user_id' => $user->id,
                'temp_user_id' => null
            ]);
        $carts->toQuery()->active()->update([
                'address_id' => $address->id
            ]);

        auth()->login($user);

        Session::forget('temp_user_id');
        Session::forget('guest_shipping_info');

        return $success;
    }

    //redirects to this method after a successfull checkout
    public function checkout_done1($combined_order_id, $payment)
    {
        $combined_order = CombinedOrder::findOrFail($combined_order_id);

        foreach ($combined_order->orders as $key => $order) {
            $order = Order::findOrFail($order->id);
            $order->payment_status = 'paid';
            $order->payment_details = $payment;
            $order->save();

            // Order paid notification to Customer, Seller, & Admin (skip for guest orders)
            if ($order->user_id != null) {
                EmailUtility::order_email($order, 'paid'); 
            }
            
            // Calculate Commission from seller, Customer Affiliate earning and Customers Club Point
            calculateCommissionAffilationClubPoint($order);
        }
        Session::put('combined_order_id', $combined_order_id);
    }
    
    //redirects to this method after a successfull checkout
    public function checkout_done($combined_order_id, $payment)
    {
        $combined_order = CombinedOrder::findOrFail($combined_order_id);

        foreach ($combined_order->orders as $key => $order) {
            $order = Order::findOrFail($order->id);
            $order->payment_status = 'paid';
            $order->payment_details = is_string($payment) ? $payment : json_encode($payment);
            $order->save();

            // Order paid notification to Customer, Seller, & Admin (skip for guest orders)
            if ($order->user_id != null) {
                try {
                    EmailUtility::order_email($order, 'paid');
                } catch (\Throwable $e) {
                    \Log::warning('Order paid email skipped: ' . $e->getMessage());
                }
            }
            // Calculate Commission from seller, Customer Affiliate earning and Customers Club Point
            try {
                calculateCommissionAffilationClubPoint($order);
            } catch (\Throwable $e) {
                \Log::warning('Commission calculation skipped: ' . $e->getMessage());
            }
        }
        Session::put('combined_order_id', $combined_order_id);
        flash(translate('Your payment was successful and your order has been confirmed.'))->success();
        return redirect()->route('order_confirmed');
    }

    // ================ Will not use after single page checkout ========[start]
    public function get_shipping_info(Request $request)
    {
        if(get_setting('guest_checkout_activation') == 0 && auth()->user() == null){
            return redirect()->route('user.login');
        }

        if (auth()->user() != null) {
            $user_id = Auth::user()->id;
            $carts = Cart::where('user_id', $user_id)->get();
        }
        else {
            $temp_user_id = $request->session()->get('temp_user_id');
            $carts = ($temp_user_id != null) ? Cart::where('temp_user_id', $temp_user_id)->get() : [];
        }
        if ($carts && count($carts) > 0) {
            $categories = Category::all();
            return view('frontend.shipping_info', compact('categories', 'carts'));
        }
        flash(translate('Your cart is empty'))->success();
        return back();
    }

    public function store_shipping_info(Request $request)
    {
        $auth_user = auth()->user();
        $temp_user_id = $request->session()->has('temp_user_id') ? $request->session()->get('temp_user_id') : null;

        if($auth_user == null && get_setting('guest_checkout_activation') == 0){
            return redirect()->route('user.login');
        }

        if($auth_user != null){
            if($request->address_id == null){
                flash(translate("Please add shipping address"))->warning();
                return redirect()->route('checkout.shipping_info');
            }

            $carts = Cart::where('user_id', $auth_user->id)->get();
            foreach ($carts as $key => $cartItem) {
                $cartItem->address_id = $request->address_id;
                $cartItem->save();
            }
        }
        else{
            if(get_setting('guest_checkout_activation') == 1){
                if($request->name == null || $request->email == null || $request->address == null ||
                    $request->country_id == null || $request->state_id == null || $request->city_id == null ||
                        $request->postal_code == null || $request->phone == null) {
                    flash(translate("Please add shipping address"))->warning();
                    return redirect()->route('checkout.shipping_info');
                }
                $shipping_info['name'] = $request->name;
                $shipping_info['email'] = $request->email;
                $shipping_info['address'] = $request->address;
                $shipping_info['country_id'] = $request->country_id;
                $shipping_info['state_id'] = $request->state_id;
                $shipping_info['city_id'] = $request->city_id;
                $shipping_info['area_id'] = $request->area_id;
                $shipping_info['postal_code'] = $request->postal_code;
                $shipping_info['phone'] = '+'.$request->country_code.$request->phone;
                $shipping_info['longitude'] = $request->longitude;
                $shipping_info['latitude'] = $request->latitude;
                $request->session()->put('guest_shipping_info', $shipping_info);
            }
            $carts = ($temp_user_id != null) ? Cart::where('temp_user_id', $temp_user_id)->get() : [];
        }

        if ($carts->isEmpty()) {
            flash(translate('Your cart is empty'))->warning();
            return redirect()->route('home');
        }

        $deliveryInfo = [];

        // Logged In User Delivery info
        if($auth_user != null){
            $address = Address::where('id', $carts[0]['address_id'])->first();
            $deliveryInfo['country_id'] = $address->country_id;
            $deliveryInfo['city_id'] = $address->city_id;
            $deliveryInfo['area_id'] = $address->area_id;
        }

        // Guest User Delivery info
        elseif($temp_user_id != null){
            $deliveryInfo['country_id'] = $request->country_id;
            $deliveryInfo['city_id'] = $request->city_id;
            $deliveryInfo['area_id'] = $request->area_id;
        }

        $carrier_list = array();
        if (get_setting('shipping_type') == 'carrier_wise_shipping') {
            $country_id = $auth_user != null ? $carts[0]['address']['country_id'] : $request->country_id;
            $zone = Country::where('id', $country_id)->first()->zone_id;

            $carrier_query = Carrier::where('status', 1);
            $carrier_query->whereIn('id',function ($query) use ($zone) {
                $query->select('carrier_id')->from('carrier_range_prices')
                    ->where('zone_id', $zone);
            })->orWhere('free_shipping', 1);
            $carrier_list = $carrier_query->get();
        }

        return view('frontend.delivery_info', compact('carts', 'carrier_list', 'deliveryInfo'));
    }

    public function store_delivery_info(Request $request)
    {
        $authUser = auth()->user();
        $tempUser = $request->session()->has('temp_user_id') ? $request->session()->get('temp_user_id') : null;
        $carts = auth()->user() != null ?
                Cart::where('user_id', $authUser->id)->get() :
                ($tempUser != null ? Cart::where('temp_user_id', $request->session()->get('temp_user_id'))->get() : null);

        if ($carts->isEmpty()) {
            flash(translate('Your cart is empty'))->warning();
            return redirect()->route('home');
        }

        $shipping_info = $authUser != null ? Address::where('id', $carts[0]['address_id'])->first() : null;
        $deliveryInfo = [];

        // Logged In User Delivery info
        if($authUser != null){
            $deliveryInfo['country_id'] = $shipping_info->country_id;
            $deliveryInfo['city_id'] = $shipping_info->city_id;
             $deliveryInfo['area_id'] = $shipping_info->area_id;
        }

        // Guest User Shipping info
        elseif($tempUser != null){
            $deliveryInfo['country_id'] = Session::get('guest_shipping_info')['country_id'];
            $deliveryInfo['city_id'] = Session::get('guest_shipping_info')['city_id'];
            $deliveryInfo['area_id'] = Session::get('guest_shipping_info')['area_id'];
        }

        $total = 0;
        $tax = 0;
        $shipping = 0;
        $subtotal = 0;

        if ($carts && count($carts) > 0) {
            foreach ($carts as $key => $cartItem) {
                $product = Product::find($cartItem['product_id']);
                $tax += cart_product_tax($cartItem, $product, false) * $cartItem['quantity'];
                $subtotal += cart_product_price($cartItem, $product, false, false) * $cartItem['quantity'];

                if (get_setting('shipping_type') != 'carrier_wise_shipping' || $request['shipping_type_' . $product->user_id] == 'pickup_point') {
                    if ($request['shipping_type_' . $product->user_id] == 'pickup_point') {
                        $cartItem['shipping_type'] = 'pickup_point';
                        $cartItem['pickup_point'] = $request['pickup_point_id_' . $product->user_id];
                    } else {
                        $cartItem['shipping_type'] = 'home_delivery';
                    }
                    $cartItem['shipping_cost'] = 0;
                    if ($cartItem['shipping_type'] == 'home_delivery') {
                        $cartItem['shipping_cost'] = getShippingCost($carts, $key, $deliveryInfo);
                    }
                } else {
                    $cartItem['shipping_type'] = 'carrier';
                    $cartItem['carrier_id'] = $request['carrier_id_' . $product->user_id];
                    $cartItem['shipping_cost'] = getShippingCost($carts, $key, $deliveryInfo, $cartItem['carrier_id']);
                }

                $shipping += $cartItem['shipping_cost'];
                $cartItem->save();
            }
            $total = $subtotal + $tax + $shipping;

            return view('frontend.payment_select', compact('carts', 'shipping_info', 'total'));
        } else {
            flash(translate('Your Cart was empty'))->warning();
            return redirect()->route('home');
        }
    }
    // ================ Will not use after single page checkout ========[End]

    public function apply_coupon_code(Request $request)
    {
        $user       = auth()->user();
        $temp_user  = Session::has('temp_user_id') ? Session::get('temp_user_id') : null;
        $coupon     = Coupon::where('code', $request->code)->first();
        $proceed    = $request->proceed;
        $response_message = array();

        // if the Coupon type is Welcome base, check the user has this coupon or not
        $canUseCoupon = true;
        if($coupon && $coupon->type == 'welcome_base'){
            if($user != null) {
                // $userCoupon = user assigned coupon
                $userCoupon = $user->userCoupon;
                if(!$userCoupon){
                    $canUseCoupon = false;
                }
            }
            else {
                $canUseCoupon = false;
            }
        }

        if ($coupon != null && $canUseCoupon) {

            //  Coupon expiry Check
            if($coupon->type != 'welcome_base') {
                $validationDateCheckCondition  = strtotime(date('d-m-Y')) >= $coupon->start_date && strtotime(date('d-m-Y')) <= $coupon->end_date;
            }
            else {
                $validationDateCheckCondition = false;
                if($userCoupon){
                    $validationDateCheckCondition  = $userCoupon->expiry_date >= strtotime(date('d-m-Y H:i:s')) ;
                }
            }
            if ($validationDateCheckCondition) {
                if (($user == null && Session::has('temp_user_id')) || CouponUsage::where('user_id', $user->id)->where('coupon_id', $coupon->id)->first() == null) {
                    $coupon_details = json_decode($coupon->details);

                    $user_carts = $user != null ?
                            Cart::where('user_id', $user->id)->where('owner_id', $coupon->user_id)->active()->get() :
                            Cart::where('owner_id', $coupon->user_id)->where('temp_user_id', $temp_user)->active()->get();

                    $coupon_discount = 0;

                    if ($coupon->type == 'cart_base' || $coupon->type == 'welcome_base') {
                        $subtotal = 0;
                        $tax = 0;
                        $shipping = 0;
                        foreach ($user_carts as $key => $cartItem) {
                            $product = Product::find($cartItem['product_id']);
                            $subtotal += cart_product_price($cartItem, $product, false, false) * $cartItem['quantity'];
                            $tax += cart_product_tax($cartItem, $product, false) * $cartItem['quantity'];
                            $shipping += $cartItem['shipping_cost'];
                        }
                        // Coupon applies to the product price only — tax and the delivery/shipping fee are excluded.
                        $sum = $subtotal;
                        if ($coupon->type == 'cart_base' && $sum >= $coupon_details->min_buy) {
                            if ($coupon->discount_type == 'percent') {
                                $coupon_discount = ($sum * $coupon->discount) / 100;
                                if ($coupon_discount > $coupon_details->max_discount) {
                                    $coupon_discount = $coupon_details->max_discount;
                                }
                            } elseif ($coupon->discount_type == 'amount') {
                                $coupon_discount = $coupon->discount;
                            }
                        }
                        elseif ($coupon->type == 'welcome_base' && $sum >= $userCoupon->min_buy)  {
                            $coupon_discount  = $userCoupon->discount_type == 'percent' ?  (($sum * $userCoupon->discount) / 100) : $userCoupon->discount;
                        }
                    }
                    elseif ($coupon->type == 'product_base') {
                        foreach ($user_carts as $key => $cartItem) {
                            $product = Product::find($cartItem['product_id']);
                            foreach ($coupon_details as $key => $coupon_detail) {
                                if ($coupon_detail->product_id == $cartItem['product_id']) {
                                    if ($coupon->discount_type == 'percent') {
                                        $coupon_discount += (cart_product_price($cartItem, $product, false, false) * $coupon->discount / 100) * $cartItem['quantity'];
                                    } elseif ($coupon->discount_type == 'amount') {
                                        $coupon_discount += $coupon->discount * $cartItem['quantity'];
                                    }
                                }
                            }
                        }
                    }

                    if ($coupon_discount > 0) {

                        $user_carts->toQuery()->update(
                            [
                                'discount' => $coupon_discount / count($user_carts),
                                'coupon_code' => $request->code,
                                'coupon_applied' => 1
                            ]
                        );

                        $response_message['response'] = 'success';
                        $response_message['message'] = translate('Coupon has been applied');
                    } else {
                        $response_message['response'] = 'warning';
                        $response_message['message'] = translate('This coupon is not applicable to your cart products!');
                    }
                } else {
                    $response_message['response'] = 'warning';
                    $response_message['message'] = translate('You already used this coupon!');
                }
            } else {
                $response_message['response'] = 'warning';
                $response_message['message'] = translate('Coupon expired!');
            }
        } else {
            $response_message['response'] = 'danger';
            $response_message['message'] = translate('Invalid coupon!');
        }

        if ($user != null) {
            $carts = Cart::where('user_id', $user->id)->active()->get();
        } else {
            $carts = ($temp_user != null) ? Cart::where('temp_user_id', $temp_user)->active()->get() : [];
        }
        // $shipping_info = Address::where('id', $carts[0]['address_id'])->first();

        $returnHTML = view('frontend.partials.cart.cart_summary', compact('coupon', 'carts', 'proceed'))->render();
        return response()->json(array('response_message' => $response_message, 'html'=>$returnHTML));
    }

    public function remove_coupon_code(Request $request)
    {
        $user       = auth()->user();
        $temp_user  = Session::has('temp_user_id') ? Session::get('temp_user_id') : null;
        $proceed    = $request->proceed;
        $carts = $user != null ? Cart::where('user_id', $user->id) : Cart::where('temp_user_id', $temp_user);
        $carts->update(
            [
                'discount' => 0.00,
                'coupon_code' => '',
                'coupon_applied' => 0
            ]
        );

        $coupon = Coupon::where('code', $request->code)->first();
        $carts = $carts->active()->get();

        // $shipping_info = Address::where('id', $carts[0]['address_id'])->first();

        return view('frontend.partials.cart.cart_summary', compact('coupon', 'carts', 'proceed'));
    }

    public function order_confirmed()
    {
        $combined_order_id = Session::get('combined_order_id');
        
        if (!$combined_order_id) {
            flash(translate('Order not found'))->error();
            return redirect()->route('home');
        }
        
        $combined_order = CombinedOrder::with([
            'user',
            'orders' => function($query) {
                $query->with([
                    'user',
                    'pickup_point',
                    'orderDetails' => function($query) {
                        $query->with('product');
                    }
                ])->distinct(); // Ensure no duplicate orders
            }
        ])->find($combined_order_id);
        
        if (!$combined_order) {
            flash(translate('Order not found'))->error();
            return redirect()->route('home');
        }
        
        // Ensure orders are loaded
        if (!$combined_order->orders || $combined_order->orders->isEmpty()) {
            flash(translate('No orders found'))->error();
            return redirect()->route('home');
        }

        // Cart::where('user_id', $combined_order->user_id)
        //     ->delete();

        Session::forget('club_point');
        Session::forget('combined_order_id');

        foreach($combined_order->orders as $order){
            if($order->notified == 0){
                // Skip notifications for guest orders
                if ($order->user_id != null) {
                    NotificationUtility::sendOrderPlacedNotification($order);
                }
                $order->notified = 1;
                $order->save();
            }
        }

        return view('frontend.order_confirmed', compact('combined_order'));
    }

    public function guestCustomerInfoCheck(Request $request){
        $user = addon_is_activated('otp_system') ?
                User::where('email', $request->email)->orWhere('phone','+'.$request->phone)->first() :
                User::where('email', $request->email)->first();
        return ($user != null) ? true : false;
    }

    public function updateDeliveryAddress(Request $request)
    {
        $proceed = 0;
        $default_carrier_id = null;
        $default_shipping_type = 'home_delivery';
        $user = auth()->user();
        $shipping_info = array();

        $carts = $user != null ?
                Cart::where('user_id', $user->id)->active()->get() :
                Cart::where('temp_user_id', $request->session()->get('temp_user_id'))->active()->get();

        $carts->toQuery()->update(['address_id' => $request->address_id]);

        $country_id = $user != null ?
                    Address::findOrFail($request->address_id)->country_id :
                    $request->address_id;
        $city_id = $user != null ?
                    Address::findOrFail($request->address_id)->city_id :
                    $request->city_id;
        $area_id = $user != null ?
                    Address::findOrFail($request->address_id)->area_id :
                    $request->area_id;

                    
        $shipping_info['country_id'] = $country_id;
        $shipping_info['city_id'] = $city_id;
        $shipping_info['area_id'] = $area_id;
        $carrier_list = array();
        if (get_setting('shipping_type') == 'carrier_wise_shipping') {
            $default_shipping_type = 'carrier';
            $zone = getZoneIdFromShippingInfo($shipping_info);

            $carrier_query = Carrier::where('status', 1);
            $carrier_query->whereIn('id',function ($query) use ($zone) {
                $query->select('carrier_id')->from('carrier_range_prices')
                    ->where('zone_id', $zone);
            })->orWhere('free_shipping', 1);
            $carrier_list = $carrier_query->get();

            if (count($carrier_list) > 1) {
                $default_carrier_id = $carrier_list->toQuery()->first()->id;
            }
        }

        $carts = $carts->fresh();

        foreach ($carts as $key => $cartItem) {
            if (get_setting('shipping_type') == 'carrier_wise_shipping') {
                $cartItem['shipping_cost'] = getShippingCost($carts, $key, $shipping_info, $default_carrier_id);
            } else {
                $cartItem['shipping_cost'] = getShippingCost($carts, $key, $shipping_info);
            }
            $cartItem['address_id'] = $user != null ? $request->address_id : 0;
            $cartItem['shipping_type'] = $default_shipping_type;
            $cartItem['carrier_id'] = $default_carrier_id;
            $cartItem->save();
        }

        $carts = $carts->fresh();

        return array(
            'delivery_info' => view('frontend.partials.cart.delivery_info', compact('carts', 'carrier_list', 'shipping_info'))->render(),
            'cart_summary' => view('frontend.partials.cart.cart_summary', compact('carts', 'proceed'))->render(),
            'carrier_count' => count($carrier_list)
        );
    }

    public function updateDeliveryInfo(Request $request)
    {
        $proceed = 0;
        $user = auth()->user();
        $shipping_info = array();

        if ($user != null) {
            $carts = Cart::where('user_id', $user->id)->active()->get();
        }
        else {
            $temp_user_id = $request->session()->get('temp_user_id');
            $carts = ($temp_user_id != null) ? Cart::where('temp_user_id', $temp_user_id)->active()->get() : [];
        }

        $user_carts = $carts->toQuery()->where('owner_id', $request->user_id)->get();

        $country_id = $user != null ?
                    Address::findOrFail($carts[0]->address_id)->country_id : $request->country_id;
        $city_id = $user != null ?
                    Address::findOrFail($carts[0]->address_id)->city_id : $request->city_id;
        $area_id = $user != null ?
                    Address::findOrFail($carts[0]->address_id)->area_id : $request->area_id;
        $shipping_info['country_id'] = $country_id;
        $shipping_info['city_id'] = $city_id;
        $shipping_info['area_id'] = $area_id;   
        $shipping_type = $request->shipping_type;
        foreach ($user_carts as $key => $cartItem) {
            if ($shipping_type != 'carrier' || $shipping_type == 'pickup_point') {
                if ($shipping_type == 'pickup_point') {
                    $cartItem['shipping_type'] = 'pickup_point';
                    $cartItem['pickup_point'] = $request->type_id;
                } else {
                    $cartItem['shipping_type'] = 'home_delivery';
                }
                $cartItem['shipping_cost'] = 0;
                if ($cartItem['shipping_type'] == 'home_delivery') {
                    $cartItem['shipping_cost'] = getShippingCost($carts, $key, $shipping_info);
                }
            } else {
                $cartItem['shipping_type'] = 'carrier';
                $cartItem['carrier_id'] = $request->type_id;
                $cartItem['shipping_cost'] = getShippingCost($user_carts, $key, $shipping_info, $cartItem['carrier_id']);
            }

            $cartItem->save();
        }

        $carts = $carts->fresh();

        return view('frontend.partials.cart.cart_summary', compact('carts', 'proceed'))->render();
    }

    public function orderRePayment(Request $request){
        $order = Order::findOrFail($request->order_id);
        if($order != null){
            $request->session()->put('payment_type', 'order_re_payment');
            $data['order_id'] = $order->id;
            $data['payment_method'] = $request->payment_option;
            $request->session()->put('payment_data', $data);

            // If block for Online payment, wallet and cash on delivery. Else block for Offline payment
            $decorator = __NAMESPACE__ . '\\Payment\\' . str_replace(' ', '', ucwords(str_replace('_', ' ', $request->payment_option))) . "Controller";
            if (class_exists($decorator)) {
                return (new $decorator)->pay($request);
            }
            else {
                $manual_payment_data = array(
                    'name'   => $request->payment_option,
                    'amount' => $order->grand_total,
                    'trx_id' => $request->trx_id,
                    'photo'  => $request->photo
                );

                $order->payment_type = $request->payment_option;
                $order->manual_payment = 1;
                $order->manual_payment_data = json_encode($manual_payment_data);
                $order->save();

                flash(translate('Payment done.'))->success();
                return redirect()->route('purchase_history.details', encrypt($order->id));
            }
        }
        flash(translate('Order Not Found'))->warning();
        return back();
    }

    public function orderRePaymentDone($payment_data, $payment_details = null)
    {
        $order = Order::findOrFail($payment_data['order_id']);
        $order->payment_status = 'paid';
        $order->payment_details = $payment_details;
        $order->payment_type = $payment_data['payment_method'];
        $order->save();
        calculateCommissionAffilationClubPoint($order);

        if($order->notified == 0){
            // Skip notifications for guest orders
            if ($order->user_id != null) {
                NotificationUtility::sendOrderPlacedNotification($order);
            }
            $order->notified = 1;
            $order->save();
        }

        Session::forget('payment_type');
        Session::forget('order_id');

        flash(translate('Payment done.'))->success();
        return redirect()->route('purchase_history.details', encrypt($order->id));
    }
}
