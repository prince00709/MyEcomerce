<?php

namespace App\Exports;

use App\Models\AI\AiGeneratedReport;
use Maatwebsite\Excel\Concerns\FromArray;
use Maatwebsite\Excel\Concerns\ShouldAutoSize;
use Maatwebsite\Excel\Concerns\WithHeadings;
use Maatwebsite\Excel\Concerns\WithMultipleSheets;
use Maatwebsite\Excel\Concerns\WithStyles;
use Maatwebsite\Excel\Concerns\WithTitle;
use PhpOffice\PhpSpreadsheet\Worksheet\Worksheet;

class AiReportExcelExport implements WithMultipleSheets
{
    public function __construct(
        private readonly AiGeneratedReport $report
    ) {}

    public function sheets(): array
    {
        return [
            new AiReportOverviewSheet($this->report),
            new AiReportDataSheet($this->report),
        ];
    }
}

class AiReportOverviewSheet implements FromArray, WithTitle, ShouldAutoSize, WithStyles
{
    public function __construct(
        private readonly AiGeneratedReport $report
    ) {}

    public function title(): string
    {
        return 'Overview & KPIs';
    }

    public function array(): array
    {
        $rows = [
            ['ecomerceNext Executive AI Report', ''],
            ['Report Title', (string) ($this->report->title ?? 'Untitled')],
            ['Report ID', (string) $this->report->uuid],
            ['Category', (string) ($this->report->category ?? 'General')],
            ['Date Range', (string) ($this->report->date_range_label ?? 'All Time')],
            ['Original Prompt', (string) $this->report->original_prompt],
            ['Total Records', (int) $this->report->row_count],
            ['AI Provider / Model', trim(($this->report->provider_slug ?? 'ecomerceNext') . ' / ' . ($this->report->model_identifier ?? ''))],
            ['Generated At', optional($this->report->created_at)->toDateTimeString() ?? ''],
            ['', ''],
            ['KPI Summary Cards', 'Value'],
        ];

        foreach ((array) ($this->report->summary_cards ?? []) as $card) {
            $rows[] = [(string) ($card['label'] ?? ''), (string) ($card['value'] ?? '')];
        }

        $insights = (array) ($this->report->ai_insights ?? []);
        if (!empty($insights)) {
            $rows[] = ['', ''];
            $rows[] = ['Executive Summary', (string) ($insights['summary'] ?? '')];

            if (!empty($insights['observations'])) {
                $rows[] = ['Key Observations', implode(" | ", (array) $insights['observations'])];
            }
            if (!empty($insights['trends'])) {
                $rows[] = ['Trends', implode(" | ", (array) $insights['trends'])];
            }
            if (!empty($insights['recommendations'])) {
                $rows[] = ['Recommendations', implode(" | ", (array) $insights['recommendations'])];
            }
        }

        return $rows;
    }

    public function styles(Worksheet $sheet): array
    {
        return [
            1 => ['font' => ['bold' => true, 'size' => 14, 'color' => ['rgb' => 'FFFFFF']], 'fill' => ['fillType' => 'solid', 'startColor' => ['rgb' => '0E1015']]],
            11 => ['font' => ['bold' => true, 'color' => ['rgb' => 'FFFFFF']], 'fill' => ['fillType' => 'solid', 'startColor' => ['rgb' => 'E31824']]],
        ];
    }
}

class AiReportDataSheet implements FromArray, WithHeadings, WithTitle, ShouldAutoSize, WithStyles
{
    public function __construct(
        private readonly AiGeneratedReport $report
    ) {}

    public function title(): string
    {
        return 'Report Data';
    }

    public function headings(): array
    {
        $cols = (array) ($this->report->columns ?? []);
        return array_map(fn (array $c) => (string) ($c['label'] ?? $c['key']), $cols);
    }

    public function array(): array
    {
        $cols = (array) ($this->report->columns ?? []);
        $data = (array) ($this->report->data_rows ?? []);
        $out = [];

        foreach ($data as $row) {
            $line = [];
            foreach ($cols as $col) {
                $val = $row[$col['key']] ?? '';
                if (($col['type'] ?? 'string') === 'boolean' && is_bool($val)) {
                    $val = $val ? 'Yes' : 'No';
                }
                $line[] = $val;
            }
            $out[] = $line;
        }

        return $out;
    }

    public function styles(Worksheet $sheet): array
    {
        return [
            1 => [
                'font' => ['bold' => true, 'color' => ['rgb' => 'FFFFFF']],
                'fill' => ['fillType' => 'solid', 'startColor' => ['rgb' => '0E1015']],
            ],
        ];
    }
}
