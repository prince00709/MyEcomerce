<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use App\Traits\PreventDemoModeChanges;
use App;

class Language extends Model
{
  use PreventDemoModeChanges;

  protected $fillable = [
    'name',
    'code',
    'app_lang_code',
    'rtl',
    'status',
  ];
}
