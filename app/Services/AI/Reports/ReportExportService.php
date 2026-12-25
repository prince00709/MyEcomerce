<?php

namespace App\Services\AI\Reports;

use App\Exports\AiReportExcelExport;
use App\Models\AI\AiGeneratedReport;
use App\Models\Upload;
use Illuminate\Http\Response;
use Illuminate\Support\Str;
use Maatwebsite\Excel\Facades\Excel;
use Mpdf\Mpdf;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class ReportExportService
{
    /**
     * Render a professional PDF for the report using mPDF (full EN/AR/BN UTF-8 support).
     * Automatically selects Portrait (<= 6 columns) or Landscape (> 6 columns).
     * Supports `disposition` = inline|attachment and `scope` = full|table.
     */
    public function exportPdf(AiGeneratedReport $report, string $disposition = 'inline', string $scope = 'full'): Response
    {
        $report->loadMissing('user:id,name,email');
        $company = $this->resolveCompanyProfile();
        $scope = strtolower($scope) === 'table' ? 'table' : 'full';

        $colCount = count((array) ($report->columns ?? []));
        $orientation = $colCount > 6 ? 'L' : 'P';

        $tempDir = storage_path('app/mpdf-tmp');
        if (!is_dir($tempDir)) {
            @mkdir($tempDir, 0775, true);
        }

        $mpdf = new Mpdf([
            'mode' => 'utf-8',
            'format' => 'A4-' . $orientation,
            'margin_left' => 11,
            'margin_right' => 11,
            'margin_top' => 11,
            'margin_bottom' => 16,
            'tempDir' => $tempDir,
            'autoScriptToLang' => true,
            'autoLangToFont' => true,
        ]);

        $title = (string) ($report->title ?? ($company['name'] . ' Report'));
        $mpdf->SetTitle($title);
        $mpdf->SetAuthor($company['name']);
        $mpdf->SetFooter(
            $company['name'] . ' • Executive AI Report | ' . $company['phone'] . ' • ' . $company['email']
            . ' | Page {PAGENO} of {nbpg}'
        );

        $html = view('reports.ai-report-pdf', [
            'report' => $report,
            'company' => $company,
            'scope' => $scope,
        ])->render();
        $mpdf->WriteHTML($html);

        $binary = $mpdf->Output('', \Mpdf\Output\Destination::STRING_RETURN);
        $safeSlug = Str::slug((string) ($report->title ?: 'ecomercenext-report')) ?: 'ecomercenext-report';
        $suffix = $scope === 'table' ? '-table' : '';
        $filename = $safeSlug . $suffix . '-' . substr($report->uuid, 0, 8) . '.pdf';
        $headerDisposition = strtolower($disposition) === 'attachment' ? 'attachment' : 'inline';

        return response($binary, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => "{$headerDisposition}; filename=\"{$filename}\"",
            'Cache-Control' => 'private, max-age=0, must-revalidate',
        ]);
    }

    /**
     * Export a multi-sheet styled Excel (.xlsx) workbook (Overview & KPIs + Data Table).
     */
    public function exportExcel(AiGeneratedReport $report): BinaryFileResponse
    {
        $report->loadMissing('user:id,name,email');
        $safeSlug = Str::slug((string) ($report->title ?: 'ecomercenext-report')) ?: 'ecomercenext-report';
        $filename = $safeSlug . '-' . substr($report->uuid, 0, 8) . '.xlsx';

        return Excel::download(new AiReportExcelExport($report), $filename);
    }

    /**
     * Dynamically resolve company branding, logo (as embedded base64 data URI for crisp mPDF rendering),
     * contact details, and Saudi CR/VAT identifiers from platform settings.
     *
     * @return array{
     *     name: string,
     *     motto: string,
     *     phone: string,
     *     email: string,
     *     address: string,
     *     website: string,
     *     cr_number: string,
     *     vat_number: string,
     *     logo_white_data_uri: ?string,
     *     logo_dark_data_uri: ?string
     * }
     */
    public function resolveCompanyProfile(): array
    {
        $footerRaw = function_exists('get_setting') ? get_setting('website_footer_settings', '') : '';
        $footerSettings = is_string($footerRaw) ? (json_decode($footerRaw, true) ?: []) : [];

        $headerRaw = function_exists('get_setting') ? get_setting('website_header_settings', '') : '';
        $headerSettings = is_string($headerRaw) ? (json_decode($headerRaw, true) ?: []) : [];

        $name = (string) (function_exists('get_setting') ? get_setting('website_name', 'ecomerceNext') : 'ecomerceNext');
        $motto = (string) (function_exists('get_setting') ? get_setting('site_motto', 'Genuine Auto Parts Across Saudi Arabia') : 'Genuine Auto Parts Across Saudi Arabia');
        $phone = (string) ($headerSettings['helpline_number'] ?? (function_exists('get_setting') ? get_setting('contact_phone', '+966 11 510 8420') : '+966 11 510 8420'));
        $email = (string) (function_exists('get_setting') ? get_setting('contact_email', 'sales@ecomercenext.com') : 'sales@ecomercenext.com');
        $address = (string) (function_exists('get_setting') ? get_setting('contact_address', 'Riyadh, Kingdom of Saudi Arabia') : 'Riyadh, Kingdom of Saudi Arabia');
        $crNumber = (string) ($footerSettings['cr_number'] ?? '');
        $vatNumber = (string) ($footerSettings['vat_number'] ?? '');
        $website = (string) config('app.url', 'https://ecomercenext.com');

        $logoWhiteUri = $this->resolveLogoDataUri(
            $footerSettings['footer_logo'] ?? (function_exists('get_setting') ? get_setting('footer_logo', '') : ''),
            'assets/img/ecomercenext-logo-white.png'
        );
        $logoDarkUri = $this->resolveLogoDataUri(
            $headerSettings['header_logo'] ?? (function_exists('get_setting') ? get_setting('header_logo', '') : ''),
            'assets/img/ecomercenext-logo.png'
        );

        return [
            'name' => $name ?: 'ecomerceNext',
            'motto' => $motto ?: 'Genuine Auto Parts Across Saudi Arabia',
            'phone' => $phone,
            'email' => $email,
            'address' => $address,
            'website' => $website,
            'cr_number' => $crNumber,
            'vat_number' => $vatNumber,
            'logo_white_data_uri' => $logoWhiteUri,
            'logo_dark_data_uri' => $logoDarkUri,
        ];
    }

    private function resolveLogoDataUri(mixed $settingValue, string $fallbackRelativePath): ?string
    {
        $candidates = [];

        if (is_numeric($settingValue) && (int) $settingValue > 0) {
            try {
                $upload = Upload::find((int) $settingValue);
                if ($upload && !empty($upload->file_name)) {
                    $candidates[] = public_path(ltrim($upload->file_name, '/'));
                }
            } catch (\Throwable) {
            }
        } elseif (is_string($settingValue) && trim($settingValue) !== '' && !Str::startsWith($settingValue, ['http://', 'https://'])) {
            $candidates[] = public_path(ltrim($settingValue, '/'));
        }

        $candidates[] = public_path(ltrim($fallbackRelativePath, '/'));
        $candidates[] = public_path('assets/img/ecomercenext-logo.png');

        foreach ($candidates as $path) {
            if (!is_string($path) || !is_file($path) || !is_readable($path)) {
                continue;
            }
            $ext = strtolower(pathinfo($path, PATHINFO_EXTENSION));
            if (!in_array($ext, ['png', 'jpg', 'jpeg', 'gif', 'webp'], true)) {
                continue;
            }
            $mime = $ext === 'jpg' ? 'image/jpeg' : 'image/' . $ext;
            $raw = @file_get_contents($path);
            if ($raw !== false && strlen($raw) > 0) {
                return "data:{$mime};base64," . base64_encode($raw);
            }
        }

        return null;
    }
}
