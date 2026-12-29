<?php

namespace App\Models;

use App;
use Illuminate\Database\Eloquent\Model;
use App\Traits\PreventDemoModeChanges;
use Illuminate\Database\Eloquent\Casts\Attribute;


class Product extends Model
{
    use PreventDemoModeChanges;
    
    protected $guarded = ['choice_attributes'];

    protected $with = ['product_translations', 'taxes', 'thumbnail'];

    public function getTranslation($field = '', $lang = false)
    {
        $lang = \App\Services\Localization::normalize((string) ($lang == false ? App::getLocale() : $lang));
        $product_translations = $this->product_translations->first(fn ($tr) => \App\Services\Localization::normalize((string) $tr->lang) === $lang);
        $value = $product_translations?->$field;
        if ($value !== null && $value !== '') {
            return $value;
        }
        return $this->$field;
    }

    public function product_translations()
    {
        return $this->hasMany(ProductTranslation::class);
    }

    public function main_category()
    {
        return $this->belongsTo(Category::class, 'category_id');
    }
    
    public function categories()
    {
        return $this->belongsToMany(Category::class, 'product_categories');
    }

    public function frequently_bought_products()
    {
        return $this->hasMany(FrequentlyBoughtProduct::class);
    }

    public function product_categories()
    {
        return $this->hasMany(ProductCategory::class);
    }

    public function brand()
    {
        return $this->belongsTo(Brand::class);
    }

    public function vehicle_fitments()
    {
        return $this->hasMany(ProductVehicleFitment::class);
    }

    public function isCompatibleWithVehicle(?int $makeId, ?int $modelId = null, ?int $year = null, ?int $engineId = null): bool
    {
        if (!$makeId) {
            return false;
        }

        $query = $this->vehicle_fitments()->where('vehicle_make_id', $makeId);
        if ($modelId) {
            $query->where('vehicle_model_id', $modelId);
        }
        if ($engineId) {
            $query->where(function ($q) use ($engineId) {
                $q->whereNull('vehicle_engine_id')->orWhere('vehicle_engine_id', $engineId);
            });
        }

        $fitments = $query->with('year')->get();
        if ($fitments->isEmpty()) {
            return false;
        }
        if (!$year) {
            return true;
        }

        foreach ($fitments as $fitment) {
            if (!$fitment->vehicle_year_id || !$fitment->year) {
                return true;
            }
            if ($fitment->year->coversYear((int) $year)) {
                return true;
            }
        }

        return false;
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function orderDetails()
    {
        return $this->hasMany(OrderDetail::class);
    }

    public function reviews()
    {
        return $this->hasMany(Review::class);
    }

    public function product_queries()
    {
        return $this->hasMany(ProductQuery::class);
    }

    public function wishlists()
    {
        return $this->hasMany(Wishlist::class);
    }

    public function stocks()
    {
        return $this->hasMany(ProductStock::class);
    }

    public function taxes()
    {
        return $this->hasMany(ProductTax::class);
    }

    public function flash_deal_products()
    {
        return $this->hasMany(FlashDealProduct::class);
    }

    public function bids()
    {
        return $this->hasMany(AuctionProductBid::class);
    }

    public function thumbnail()
    {
        return $this->belongsTo(Upload::class, 'thumbnail_img');
    }

    public function scopePhysical($query)
    {
        return $query->where('digital', 0);
    }

    public function scopeDigital($query)
    {
        return $query->where('digital', 1);
    }

    public function carts()
    {
        return $this->hasMany(Cart::class);
    }
    
    public function groupProductSlotItems()
    {
        return $this->hasMany(GroupProductSlotItem::class);
    }

    public function scopeNotArchived($query)
    {
        return $query->whereNull('archived_at');
    }

    public function scopeIsApprovedPublished($query)
    {
        return $query->where('approved', '1')->where('published', 1)->whereNull('archived_at');
    }

    public function last_viewed_products()
    {
        return $this->hasMany(LastViewedProduct::class);
    }

    public function warranty()
    {
        return $this->belongsTo(Warranty::class);
    }

    public function warrantyNote()
    {
        return $this->belongsTo(Note::class, 'warranty_note_id');
    }

    public function refundNote()
    {
        return $this->belongsTo(Note::class, 'refund_note_id');
    }

    // add gallery image to thumb

   public function thumbnailImg(): Attribute
    {
        return Attribute::get(function ($value, $attributes) {
            $photos = $attributes['photos'] ?? null;

            if ($photos) {
                $photosArray = explode(',', $photos);
                $count = count($photosArray);

                return $value ?: ($count > 0 ? $photosArray[0] : null);
            }

            return $value;
        });
    }


    protected function videoLink(): Attribute
    {
        return Attribute::make(
            get: function ($value) {
                if ($value === null || $value === '') {
                    return null;
                }
                if (is_array($value)) {
                    return array_values(array_filter(array_map('trim', $value), fn ($v) => $v !== ''));
                }
                $decoded = json_decode((string) $value, true);
                if (json_last_error() === JSON_ERROR_NONE && is_array($decoded)) {
                    return array_values(array_filter(array_map('trim', $decoded), fn ($v) => $v !== ''));
                }
                $trimmed = trim((string) $value);
                return $trimmed !== '' ? [$trimmed] : null;
            },
            set: function ($value) {
                if ($value === null || $value === '') {
                    return null;
                }
                if (is_string($value)) {
                    $decoded = json_decode($value, true);
                    if (json_last_error() === JSON_ERROR_NONE && is_array($decoded)) {
                        $value = $decoded;
                    } else {
                        $trimmed = trim($value);
                        $value = $trimmed !== '' ? [$trimmed] : [];
                    }
                }
                if (!is_array($value)) {
                    return null;
                }

                $filtered = array_values(array_filter(
                    array_map(fn ($item) => is_scalar($item) ? trim((string) $item) : '', $value),
                    fn ($item) => $item !== ''
                ));

                return empty($filtered) ? null : json_encode($filtered);
            },
        );
    }


}
