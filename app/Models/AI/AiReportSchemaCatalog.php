<?php

namespace App\Models\AI;

use Illuminate\Database\Eloquent\Model;

class AiReportSchemaCatalog extends Model
{
    protected $table = 'ai_report_schema_catalogs';

    protected $fillable = [
        'entity_key',
        'table_name',
        'display_name',
        'category',
        'columns',
        'relationships',
        'primary_key',
        'date_column',
        'search_keywords',
        'is_active',
    ];

    protected $casts = [
        'columns' => 'array',
        'relationships' => 'array',
        'search_keywords' => 'array',
        'is_active' => 'boolean',
    ];
}
