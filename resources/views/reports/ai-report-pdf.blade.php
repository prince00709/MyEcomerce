<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>{{ $report->title ?? ($company['name'] ?? 'ecomerceNext') . ' Report' }}</title>
    <style>
        body {
            font-family: 'dejavusans', sans-serif;
            color: #111827;
            font-size: 9.5pt;
            line-height: 1.45;
            margin: 0;
            padding: 0;
        }
        .letterhead {
            background-color: #0E1015;
            color: #FFFFFF;
            padding: 16px 20px;
            border-bottom: 4px solid #E31824;
            margin-bottom: 14px;
        }
        .lh-table {
            width: 100%;
            border-collapse: collapse;
        }
        .lh-logo {
            height: 36px;
            max-width: 165px;
            margin-bottom: 5px;
        }
        .company-name {
            font-size: 14.5pt;
            font-weight: bold;
            color: #FFFFFF;
            letter-spacing: 0.3px;
        }
        .company-motto {
            font-size: 8pt;
            color: #CBD5E1;
            margin-top: 2px;
        }
        .company-contact {
            text-align: right;
            font-size: 8pt;
            color: #E2E8F0;
            line-height: 1.5;
        }
        .doc-badge {
            display: inline-block;
            background-color: #E31824;
            color: #FFFFFF;
            font-size: 7pt;
            font-weight: bold;
            text-transform: uppercase;
            letter-spacing: 0.6px;
            padding: 2px 8px;
            margin-bottom: 5px;
        }
        .title-panel {
            background-color: #F8F9FB;
            border: 1px solid #E2E5EC;
            border-left: 4px solid #E31824;
            padding: 12px 14px;
            margin-bottom: 14px;
        }
        .report-title {
            font-size: 14pt;
            font-weight: bold;
            color: #0E1015;
            margin: 0 0 6px 0;
        }
        .meta-grid {
            width: 100%;
            border-collapse: collapse;
            font-size: 8pt;
            color: #4B5563;
        }
        .meta-grid td {
            padding: 2px 10px 2px 0;
        }
        .meta-label {
            font-weight: bold;
            color: #111827;
        }
        .prompt-strip {
            margin-top: 6px;
            padding-top: 6px;
            border-top: 1px dashed #D1D5DB;
            font-size: 8.2pt;
            color: #374151;
        }
        .warning-box {
            background: #FFFBEB;
            border: 1px solid #F59E0B;
            padding: 8px 12px;
            font-size: 8.2pt;
            color: #92400E;
            margin-bottom: 12px;
        }
        .section-heading {
            font-size: 9.5pt;
            font-weight: bold;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            color: #0E1015;
            border-bottom: 2px solid #0E1015;
            padding-bottom: 3px;
            margin: 14px 0 8px 0;
        }
        .kpi-table {
            width: 100%;
            border-collapse: separate;
            border-spacing: 6px 0;
            margin: 0 -6px 12px -6px;
        }
        .kpi-card {
            background: #FFFFFF;
            border: 1px solid #E2E5EC;
            border-top: 3px solid #E31824;
            padding: 9px 11px;
            vertical-align: top;
        }
        .kpi-label {
            font-size: 7.5pt;
            text-transform: uppercase;
            color: #666D7A;
            font-weight: bold;
        }
        .kpi-value {
            font-size: 12.5pt;
            font-weight: bold;
            color: #0E1015;
            margin-top: 3px;
        }
        .kpi-sub {
            font-size: 7.2pt;
            color: #6B7280;
            margin-top: 2px;
        }
        .insights-box {
            background: #F9FAFB;
            border: 1px solid #E2E5EC;
            padding: 10px 14px;
            margin-bottom: 14px;
            font-size: 8.6pt;
        }
        .insights-summary {
            font-weight: bold;
            color: #0E1015;
            margin-bottom: 6px;
        }
        .insights-cols {
            width: 100%;
            border-collapse: collapse;
        }
        .insights-cols td {
            vertical-align: top;
            padding-right: 12px;
            width: 50%;
        }
        .insights-subhead {
            font-size: 7.8pt;
            font-weight: bold;
            color: #E31824;
            text-transform: uppercase;
            margin: 6px 0 3px 0;
        }
        .insights-list {
            margin: 0;
            padding-left: 14px;
        }
        .insights-list li {
            margin-bottom: 3px;
        }
        table.data-table {
            width: 100%;
            border-collapse: collapse;
            font-size: 8.2pt;
            margin-top: 4px;
        }
        table.data-table thead th {
            background-color: #0E1015;
            color: #FFFFFF;
            font-weight: bold;
            text-align: left;
            padding: 7px 8px;
            border: 1px solid #0E1015;
            font-size: 7.8pt;
            text-transform: uppercase;
            letter-spacing: 0.3px;
        }
        table.data-table thead th.num,
        table.data-table tbody td.num,
        table.data-table tfoot td.num {
            text-align: right;
        }
        table.data-table tbody td {
            padding: 6px 8px;
            border: 1px solid #E2E5EC;
            vertical-align: top;
            color: #1F2937;
        }
        table.data-table tbody tr:nth-child(even) td {
            background-color: #F8F9FB;
        }
        table.data-table tfoot td {
            background-color: #EEF1F6;
            border: 1px solid #CBD1DC;
            border-top: 2px solid #0E1015;
            font-weight: bold;
            color: #0E1015;
            padding: 7px 8px;
        }
        .signoff-bar {
            margin-top: 16px;
            padding-top: 8px;
            border-top: 1px solid #E2E5EC;
            font-size: 7.6pt;
            color: #666D7A;
        }
    </style>
</head>
<body>
@php
    $company = $company ?? [
        'name' => 'ecomerceNext',
        'motto' => 'Genuine Auto Parts Across Saudi Arabia',
        'phone' => '+966 11 510 8420',
        'email' => 'sales@ecomercenext.com',
        'address' => 'Riyadh, Kingdom of Saudi Arabia',
        'website' => config('app.url', ''),
        'cr_number' => '',
        'vat_number' => '',
        'logo_white_data_uri' => null,
        'logo_dark_data_uri' => null,
    ];
    $scope = $scope ?? 'full';
    $columns = is_array($report->columns) ? $report->columns : [];
    $rows = is_array($report->data_rows) ? $report->data_rows : [];
    $cards = is_array($report->summary_cards) ? $report->summary_cards : [];
    $insights = is_array($report->ai_insights) ? $report->ai_insights : null;

    // Precompute dynamic column totals for currency/integer/number columns
    $colTotals = [];
    $hasAnyTotal = false;
    foreach ($columns as $col) {
        $key = $col['key'] ?? '';
        $type = $col['type'] ?? 'string';
        if (in_array($type, ['currency', 'integer', 'number'], true) && !str_ends_with($key, '_id') && $key !== 'id') {
            $sum = 0.0;
            $numericSeen = 0;
            foreach ($rows as $r) {
                $v = $r[$key] ?? null;
                if (is_numeric($v)) {
                    $sum += (float) $v;
                    $numericSeen++;
                }
            }
            if ($numericSeen > 0) {
                $colTotals[$key] = ['type' => $type, 'sum' => $sum];
                $hasAnyTotal = true;
            }
        }
    }
@endphp

<!-- Dynamic Company Letterhead -->
<div class="letterhead">
    <table class="lh-table">
        <tr>
            <td style="width: 58%; vertical-align: middle;">
                @if(!empty($company['logo_white_data_uri']))
                    <img src="{{ $company['logo_white_data_uri'] }}" alt="{{ $company['name'] }}" class="lh-logo" /><br>
                @endif
                <div class="company-name">{{ $company['name'] }}</div>
                @if(!empty($company['motto']))
                    <div class="company-motto">{{ $company['motto'] }}</div>
                @endif
            </td>
            <td class="company-contact" style="width: 42%; vertical-align: middle;">
                <div class="doc-badge">{{ $scope === 'table' ? 'DATA TABLE REPORT' : 'EXECUTIVE AI REPORT' }}</div><br>
                @if(!empty($company['address']))<div>{{ $company['address'] }}</div>@endif
                <div>
                    @if(!empty($company['phone']))Tel: {{ $company['phone'] }}@endif
                    @if(!empty($company['phone']) && !empty($company['email'])) &nbsp;|&nbsp; @endif
                    @if(!empty($company['email'])){{ $company['email'] }}@endif
                </div>
                @if(!empty($company['cr_number']) || !empty($company['vat_number']))
                    <div>
                        @if(!empty($company['cr_number']))CR: {{ $company['cr_number'] }}@endif
                        @if(!empty($company['cr_number']) && !empty($company['vat_number'])) &nbsp;|&nbsp; @endif
                        @if(!empty($company['vat_number']))VAT: {{ $company['vat_number'] }}@endif
                    </div>
                @endif
            </td>
        </tr>
    </table>
</div>

<!-- Report Title & Metadata Panel -->
<div class="title-panel">
    <div class="report-title">{{ $report->title ?? 'Business Report' }}</div>
    <table class="meta-grid">
        <tr>
            <td><span class="meta-label">Report Ref:</span> {{ strtoupper(substr($report->uuid, 0, 8)) }}</td>
            <td><span class="meta-label">Category:</span> {{ $report->category ?? 'General' }}</td>
            <td><span class="meta-label">Period:</span> {{ $report->date_range_label ?? 'All Time' }}</td>
            <td><span class="meta-label">Records:</span> {{ number_format((int) $report->row_count) }}</td>
        </tr>
        <tr>
            <td><span class="meta-label">Generated:</span> {{ optional($report->created_at)->format('Y-m-d H:i') }}</td>
            <td><span class="meta-label">Prepared By:</span> {{ $report->user?->name ?? 'Administrator' }}</td>
            <td colspan="2"><span class="meta-label">Engine:</span> {{ $report->provider_slug ? ($report->provider_slug . ' / ' . $report->model_identifier) : 'Verified SQL Engine' }}</td>
        </tr>
    </table>
    @if(!empty($report->original_prompt))
        <div class="prompt-strip">
            <span class="meta-label">Report Request:</span> {{ $report->original_prompt }}
        </div>
    @endif
</div>

@if(!empty($report->limitation_warning['message']))
    <div class="warning-box">
        <strong>Notice:</strong> {{ $report->limitation_warning['message'] }}
    </div>
@endif

@if($scope === 'full')
    @if(!empty($cards))
        <div class="section-heading">Key Performance Indicators</div>
        <table class="kpi-table">
            <tr>
                @foreach(array_slice($cards, 0, 4) as $card)
                    <td class="kpi-card" style="width: {{ round(100 / max(1, min(4, count($cards))), 2) }}%;">
                        <div class="kpi-label">{{ $card['label'] ?? '' }}</div>
                        <div class="kpi-value">{{ $card['value'] ?? '0' }}</div>
                        @if(!empty($card['sublabel']))
                            <div class="kpi-sub">{{ $card['sublabel'] }}</div>
                        @endif
                    </td>
                @endforeach
            </tr>
        </table>
    @endif

    @if(!empty($insights['summary']))
        <div class="section-heading">Executive AI Insights</div>
        <div class="insights-box">
            <div class="insights-summary">{{ $insights['summary'] }}</div>
            <table class="insights-cols">
                <tr>
                    <td>
                        @if(!empty($insights['observations']))
                            <div class="insights-subhead">Key Observations</div>
                            <ul class="insights-list">
                                @foreach($insights['observations'] as $obs)
                                    <li>{{ $obs }}</li>
                                @endforeach
                            </ul>
                        @endif
                        @if(!empty($insights['trends']))
                            <div class="insights-subhead">Trends &amp; Patterns</div>
                            <ul class="insights-list">
                                @foreach($insights['trends'] as $tr)
                                    <li>{{ $tr }}</li>
                                @endforeach
                            </ul>
                        @endif
                    </td>
                    <td>
                        @if(!empty($insights['recommendations']))
                            <div class="insights-subhead">Recommended Actions</div>
                            <ul class="insights-list">
                                @foreach($insights['recommendations'] as $rec)
                                    <li>{{ $rec }}</li>
                                @endforeach
                            </ul>
                        @endif
                    </td>
                </tr>
            </table>
        </div>
    @endif
@endif

<div class="section-heading">Verified Report Data ({{ number_format(count($rows)) }} Rows)</div>
@if(empty($rows) || empty($columns))
    <p style="font-size: 9pt; color: #6B7280;">No matching database records were found for the applied filters.</p>
@else
    <table class="data-table">
        <thead>
            <tr>
                <th style="width: 30px;">#</th>
                @foreach($columns as $col)
                    @php
                        $isNum = in_array($col['type'] ?? 'string', ['currency', 'integer', 'number', 'percentage'], true);
                    @endphp
                    <th class="{{ $isNum ? 'num' : '' }}">{{ $col['label'] ?? $col['key'] }}</th>
                @endforeach
            </tr>
        </thead>
        <tbody>
            @foreach($rows as $idx => $row)
                <tr>
                    <td>{{ $idx + 1 }}</td>
                    @foreach($columns as $col)
                        @php
                            $key = $col['key'] ?? '';
                            $type = $col['type'] ?? 'string';
                            $val = $row[$key] ?? null;
                            $isNum = in_array($type, ['currency', 'integer', 'number', 'percentage'], true);
                            if ($val === null || $val === '') {
                                $display = '—';
                            } elseif ($type === 'currency' && is_numeric($val)) {
                                $display = base_currency_symbol() . ' ' . number_format((float) $val, 2);
                            } elseif ($type === 'percentage' && is_numeric($val)) {
                                $display = number_format((float) $val, 2) . '%';
                            } elseif ($type === 'integer' && is_numeric($val)) {
                                $display = number_format((float) $val, 0);
                            } elseif ($type === 'number' && is_numeric($val)) {
                                $display = number_format((float) $val, 2);
                            } elseif ($type === 'boolean') {
                                $display = $val ? 'Yes' : 'No';
                            } else {
                                $display = (string) $val;
                            }
                        @endphp
                        <td class="{{ $isNum ? 'num' : '' }}">{{ $display }}</td>
                    @endforeach
                </tr>
            @endforeach
        </tbody>
        @if($hasAnyTotal)
            <tfoot>
                <tr>
                    <td>Σ</td>
                    @foreach($columns as $cIdx => $col)
                        @php
                            $key = $col['key'] ?? '';
                            $tot = $colTotals[$key] ?? null;
                            $isNum = $tot !== null;
                            $display = '';
                            if ($cIdx === 0 && !$isNum) {
                                $display = 'Totals (' . count($rows) . ' rows)';
                            } elseif ($tot !== null) {
                                $display = match ($tot['type']) {
                                    'currency' => base_currency_symbol() . ' ' . number_format($tot['sum'], 2),
                                    'integer' => number_format($tot['sum'], 0),
                                    default => number_format($tot['sum'], 2),
                                };
                            }
                        @endphp
                        <td class="{{ $isNum ? 'num' : '' }}">{{ $display }}</td>
                    @endforeach
                </tr>
            </tfoot>
        @endif
    </table>
@endif

<div class="signoff-bar">
    <strong>{{ $company['name'] }}</strong> • System-verified report generated directly from live platform records • Report UUID: {{ $report->uuid }}
</div>
</body>
</html>
