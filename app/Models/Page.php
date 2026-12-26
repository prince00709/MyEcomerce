<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use App\Traits\PreventDemoModeChanges;
use App;

class Page extends Model
{
    protected $guarded = ['id'];
  use PreventDemoModeChanges;

  public function getTranslation($field = '', $lang = false){
      $lang = \App\Services\Localization::normalize((string) ($lang == false ? App::getLocale() : $lang));
      $page_translation = $this->page_translations->first(fn ($tr) => \App\Services\Localization::normalize((string) $tr->lang) === $lang);
      $value = $page_translation?->$field;
      return ($value !== null && $value !== '') ? $value : $this->$field;
  }

  public function page_translations(){
    return $this->hasMany(PageTranslation::class);
  }
}
