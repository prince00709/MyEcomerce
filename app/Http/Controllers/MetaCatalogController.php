<?php

namespace App\Http\Controllers;

use App\Services\MetaCatalogFeedService;
use Illuminate\Http\Request;

class MetaCatalogController extends Controller
{
    private MetaCatalogFeedService $feedService;

    public function __construct(MetaCatalogFeedService $feedService)
    {
        $this->feedService = $feedService;

        $this->middleware(['auth', 'admin', 'permission:product_bulk_export'])
            ->only(['index', 'download']);
    }

    public function index()
    {
        return view('backend.product.catalog.index');
    }

    public function download(string $format, Request $request)
    {
        $publishedOnly = (int) $request->get('published_only', 1) === 1;

        return $this->buildFeedResponse($format, $publishedOnly, true);
    }

    public function publicFeed(string $format)
    {
        return $this->buildFeedResponse($format, true, false);
    }

    private function buildFeedResponse(string $format, bool $publishedOnly, bool $asAttachment)
    {
        $format = strtolower($format);

        if (!in_array($format, ['csv', 'xml'])) {
            abort(404);
        }

        $rows = $this->feedService->getRows($publishedOnly);

        if ($format === 'csv') {
            return $this->csvResponse($rows, $asAttachment);
        }

        return $this->xmlResponse($rows, $asAttachment);
    }

    private function csvResponse(array $rows, bool $asAttachment)
    {
        $headers = [
            'id',
            'title',
            'description',
            'availability',
            'condition',
            'price',
            'sale_price',
            'link',
            'image_link',
            'additional_image_link',
            'brand',
            'item_group_id',
            'google_product_category',
            'fb_product_category',
            'product_type',
            'quantity_to_sell_on_facebook',
            'color',
            'size',
            'status',
        ];

        $stream = fopen('php://temp', 'w+');
        fputcsv($stream, $headers);

        foreach ($rows as $row) {
            $line = [];
            foreach ($headers as $header) {
                $line[] = $row[$header] ?? '';
            }
            fputcsv($stream, $line);
        }

        rewind($stream);
        $content = stream_get_contents($stream);
        fclose($stream);

        $disposition = $asAttachment ? 'attachment' : 'inline';

        return response($content, 200, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => $disposition . '; filename="meta_catalog.csv"',
        ]);
    }

    private function xmlResponse(array $rows, bool $asAttachment)
    {
        $xml = '<?xml version="1.0" encoding="UTF-8"?>';
        $xml .= '<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">';
        $xml .= '<channel>';
        $xml .= '<title>' . $this->xmlEscape((string) (get_setting('site_name') ?? 'Catalog')) . '</title>';
        $xml .= '<description>Meta Catalog Feed</description>';
        $xml .= '<link>' . $this->xmlEscape(url('/')) . '</link>';

        foreach ($rows as $row) {
            $xml .= '<item>';
            $xml .= '<g:id>' . $this->xmlEscape((string) ($row['id'] ?? '')) . '</g:id>';
            $xml .= '<g:title>' . $this->xmlEscape((string) ($row['title'] ?? '')) . '</g:title>';
            $xml .= '<g:description>' . $this->xmlEscape((string) ($row['description'] ?? '')) . '</g:description>';
            $xml .= '<g:link>' . $this->xmlEscape((string) ($row['link'] ?? '')) . '</g:link>';
            $xml .= '<g:image_link>' . $this->xmlEscape((string) ($row['image_link'] ?? '')) . '</g:image_link>';

            if (!empty($row['additional_image_link'])) {
                $images = preg_split('/\s*,\s*/', (string) $row['additional_image_link']);
                foreach ($images as $image) {
                    if (!empty($image)) {
                        $xml .= '<g:additional_image_link>' . $this->xmlEscape((string) $image) . '</g:additional_image_link>';
                    }
                }
            }

            $xml .= '<g:availability>' . $this->xmlEscape((string) ($row['availability'] ?? '')) . '</g:availability>';
            $xml .= '<g:condition>' . $this->xmlEscape((string) ($row['condition'] ?? 'new')) . '</g:condition>';
            $xml .= '<g:price>' . $this->xmlEscape((string) ($row['price'] ?? '')) . '</g:price>';

            $xml .= '<g:brand>' . $this->xmlEscape((string) ($row['brand'] ?? '')) . '</g:brand>';

            if (!empty($row['item_group_id'])) {
                $xml .= '<g:item_group_id>' . $this->xmlEscape((string) $row['item_group_id']) . '</g:item_group_id>';
            }
            if (!empty($row['google_product_category'])) {
                $xml .= '<g:google_product_category>' . $this->xmlEscape((string) $row['google_product_category']) . '</g:google_product_category>';
            }
            if (!empty($row['product_type'])) {
                $xml .= '<g:product_type>' . $this->xmlEscape((string) $row['product_type']) . '</g:product_type>';
            }

            $xml .= '<g:identifier_exists>FALSE</g:identifier_exists>';

            $xml .= '</item>';
        }

        $xml .= '</channel></rss>';

        $disposition = $asAttachment ? 'attachment' : 'inline';

        return response($xml, 200, [
            'Content-Type' => 'application/xml; charset=UTF-8',
            'Content-Disposition' => $disposition . '; filename="meta_catalog.xml"',
        ]);
    }

    private function xmlEscape(string $value): string
    {
        return htmlspecialchars($value, ENT_QUOTES | ENT_XML1, 'UTF-8');
    }
}
