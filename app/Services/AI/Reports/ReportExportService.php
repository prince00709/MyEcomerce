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
     * Dynamically resolve company branding, logo (as embedded base64 data URI for crisp PDF rendering),
     * contact details, and business registration / VAT identifiers from platform settings.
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
        $footerRaw = \App\Support\Settings::get('website_footer_settings', '');
        $footerSettings = is_string($footerRaw) ? (json_decode($footerRaw, true) ?: []) : [];

        $headerRaw = \App\Support\Settings::get('website_header_settings', '');
        $headerSettings = is_string($headerRaw) ? (json_decode($headerRaw, true) ?: []) : [];

        $name = (string) \App\Support\Settings::get('website_name', 'ecomerceNext');
        $motto = (string) \App\Support\Settings::get('site_motto', 'Multi-Vendor Online Marketplace');
        $phone = (string) ($headerSettings['helpline_number'] ?? \App\Support\Settings::get('contact_phone', ''));
        $email = (string) \App\Support\Settings::get('contact_email', 'support@ecomercenext.com');
        $address = (string) \App\Support\Settings::get('contact_address', '');
        $crNumber = (string) ($footerSettings['cr_number'] ?? '');
        $vatNumber = (string) ($footerSettings['vat_number'] ?? '');
        $website = (string) config('app.url', 'https://ecomercenext.com');

        $logoWhiteUri = $this->resolveLogoDataUri(
            $footerSettings['footer_logo'] ?? \App\Support\Settings::get('footer_logo', ''),
            'assets/img/ecomercenext-logo-white.png'
        );
        $logoDarkUri = $this->resolveLogoDataUri(
            $headerSettings['header_logo'] ?? \App\Support\Settings::get('header_logo', ''),
            'assets/img/ecomercenext-logo.png'
        );

        return [
            'name' => $name ?: 'ecomerceNext',
            'motto' => $motto ?: 'Multi-Vendor Online Marketplace',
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
