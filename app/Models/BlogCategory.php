<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use App\Traits\PreventDemoModeChanges;
use Illuminate\Database\Eloquent\SoftDeletes;

class BlogCategory extends Model
{
    protected $guarded = ['id'];
    use PreventDemoModeChanges;

    use SoftDeletes;
    
    public function posts()
    {
        return $this->hasMany(Blog::class, 'category_id');
    }
}
