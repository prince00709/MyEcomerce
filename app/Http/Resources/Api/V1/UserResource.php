<?php

namespace App\Http\Resources\Api\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class UserResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $roles = $this->getRoleNames()->values()->all();
        $isSuperAdmin = $this->user_type === 'admin' || in_array('Super Admin', $roles, true);
        // Super Admin always gets every permission, even if the role row was changed.
        $permissions = $isSuperAdmin
            ? \Spatie\Permission\Models\Permission::query()->pluck('name')->values()->all()
            : $this->getAllPermissions()->pluck('name')->values()->all();

        return [
            'id' => $this->id,
            'name' => $this->name,
            'email' => $this->email,
            'phone' => $this->phone,
            'user_type' => $this->user_type,
            'avatar' => $this->avatar_original ? uploaded_asset($this->avatar_original) : ($this->avatar ?: null),
            'address' => $this->address,
            'country' => $this->country,
            'state' => $this->state,
            'city' => $this->city,
            'postal_code' => $this->postal_code,
            'balance' => (float) ($this->balance ?? 0),
            'balance_formatted' => single_price((float) ($this->balance ?? 0)),
            'email_verified' => $this->email_verified_at !== null,
            'banned' => (bool) $this->banned,
            'account_type' => $this->account_type ?? 'retail',
            'company_name' => $this->company_name,
            'commercial_registration_no' => $this->commercial_registration_no,
            'vat_number' => $this->vat_number,
            'business_type' => $this->business_type,
            'b2b_status' => $this->b2b_status,
            'is_approved_b2b' => method_exists($this->resource, 'isApprovedB2B') ? $this->resource->isApprovedB2B() : false,
            'b2b_discount_percent' => method_exists($this->resource, 'b2bDiscountPercent') ? $this->resource->b2bDiscountPercent() : 0.0,
            'customer_group' => $this->whenLoaded('customerGroup', function () {
                return $this->customerGroup ? [
                    'id' => $this->customerGroup->id,
                    'name' => $this->customerGroup->name,
                    'slug' => $this->customerGroup->slug,
                    'discount_percent' => (float) $this->customerGroup->discount_percent,
                ] : null;
            }),
            'shop' => $this->whenLoaded('shop', function () {
                return $this->shop ? [
                    'id' => $this->shop->id,
                    'name' => $this->shop->name,
                    'slug' => $this->shop->slug,
                    'logo' => $this->shop->logo ? uploaded_asset($this->shop->logo) : null,
                    'verification_status' => (bool) $this->shop->verification_status,
                    'admin_to_pay' => (float) ($this->shop->admin_to_pay ?? 0),
                    'rating' => (float) ($this->shop->rating ?? 0),
                ] : null;
            }),
            'roles' => $roles,
            'permissions' => $permissions,
            'is_super_admin' => $isSuperAdmin,
            'two_factor_enabled' => method_exists($this->resource, 'hasTwoFactorEnabled')
                ? $this->resource->hasTwoFactorEnabled()
                : false,
            'created_at' => optional($this->created_at)->toIso8601String(),
        ];
    }
}
