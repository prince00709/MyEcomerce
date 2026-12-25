<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use App\Traits\PreventDemoModeChanges;

class PreorderConversationMessage extends Model
{
    protected $guarded = ['id'];
    use HasFactory,PreventDemoModeChanges;
    public function preorderConversationThread()
    {
        return $this->belongsTo(PreorderConversationThread::class);
    }
    
    public function sender(){
        return $this->belongsTo(User::class, 'sender_id');
    }
}
