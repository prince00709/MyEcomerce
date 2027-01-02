<?php

namespace App\Http\Controllers;

use App\Models\Country;
use App\Models\CustomerGroup;
use App\Models\User;
use App\Support\Settings;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;

class B2BAccountController extends Controller
{
    public function showRegistrationForm()
    {
        $groups = CustomerGroup::where('status', true)->orderBy('discount_percent')->get();
        return view('frontend.ecomercenext.b2b_register', compact('groups'));
    }

    public function register(Request $request)
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:140'],
            'email' => ['required', 'email', 'max:160', 'unique:users,email'],
            'phone' => ['required', 'string', 'max:25'],
            'password' => ['required', 'string', 'min:6', 'confirmed'],
            'company_name' => ['required', 'string', 'max:180'],
            'commercial_registration_no' => ['required', 'string', 'max:60'],
            'vat_number' => ['nullable', 'string', 'max:60'],
            'business_type' => ['required', 'in:wholesaler,retailer,corporate,distributor,workshop,fleet'],
            'country' => ['nullable', 'string', 'max:100'],
            'city' => ['required', 'string', 'max:100'],
            'address' => ['nullable', 'string', 'max:255'],
        ]);

        $cleanPhone = preg_replace('/[^\d+]/', '', $validated['phone']) ?? '';
        if ($cleanPhone !== '' && !str_starts_with($cleanPhone, '+')) {
            $defaultDial = preg_replace('/[^\d+]/', '', (string) Settings::get('default_phone_code', '')) ?? '';
            if ($defaultDial !== '') {
                $prefix = str_starts_with($defaultDial, '+') ? $defaultDial : ('+' . $defaultDial);
                $cleanPhone = $prefix . ltrim($cleanPhone, '0+');
            }
        }

        $resolvedCountry = trim((string) ($validated['country'] ?? ''));
        if ($resolvedCountry === '') {
            $defaultCode = strtoupper(trim((string) Settings::get('default_country_code', '')));
            $defaultCountry = $defaultCode !== ''
                ? Country::where('code', $defaultCode)->where('status', 1)->first()
                : Country::where('status', 1)->orderBy('id')->first();
            $resolvedCountry = $defaultCountry?->name ?? 'Bangladesh';
        }

        $groupSlug = match ($validated['business_type']) {
            'distributor' => 'distributor',
            'wholesaler' => 'wholesaler',
            'retailer' => 'retailer',
            'corporate' => 'corporate',
            default => 'retailer',
        };
        $defaultGroup = CustomerGroup::where('slug', $groupSlug)->first()
            ?: CustomerGroup::where('is_default', true)->first();

        $user = User::create([
            'name' => $validated['name'],
            'email' => $validated['email'],
            'phone' => $cleanPhone,
            'password' => Hash::make($validated['password']),
            'email_verified_at' => now(),
            'country' => $resolvedCountry,
            'city' => $validated['city'],
            'address' => $validated['address'] ?? null,
            'account_type' => 'business',
            'company_name' => $validated['company_name'],
            'commercial_registration_no' => $validated['commercial_registration_no'],
            'vat_number' => $validated['vat_number'] ?? null,
            'business_type' => $validated['business_type'],
            'b2b_status' => 'pending',
            'customer_group_id' => $defaultGroup?->id,
        ]);
        $user->user_type = 'customer';
        $user->save();

        Auth::login($user);

        flash(translate('Your B2B business account has been submitted and is pending admin approval.'))->success();
        return redirect()->route('dashboard');
    }
}
