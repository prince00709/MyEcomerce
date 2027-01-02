<?php

namespace App\Services;

class CmsHtmlSanitizer
{
    private const ALLOWED_TAGS = [
        'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
        'p', 'br', 'hr', 'blockquote', 'pre', 'code',
        'ul', 'ol', 'li', 'dl', 'dt', 'dd',
        'strong', 'b', 'em', 'i', 'u', 's', 'small', 'mark', 'sub', 'sup',
        'a', 'span', 'div', 'section', 'article', 'header', 'aside',
        'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'colgroup', 'col',
        'img', 'figure', 'figcaption',
        'details', 'summary',
    ];

    private const ALLOWED_ATTRS = [
        'a' => ['href', 'title', 'target', 'rel', 'data-cms-button'],
        'img' => ['src', 'alt', 'title', 'width', 'height'],
        'td' => ['colspan', 'rowspan'],
        'th' => ['colspan', 'rowspan'],
        'details' => ['open'],
        '*' => ['id', 'class', 'dir', 'lang', 'style', 'data-cms-block'],
    ];

    private const ALLOWED_STYLE_PROPS = [
        'color',
        'background-color',
        'text-align',
        'font-family',
        'font-size',
        'font-weight',
        'line-height',
        'width',
        'max-width',
        'border-color',
        'border-radius',
    ];

    /**
     * Sanitize untrusted/CMS HTML while preserving safe semantic formatting.
     */
    public static function clean(?string $html): string
    {
        $raw = (string) ($html ?? '');
        if (trim($raw) === '') {
            return '';
        }

        // Strip dangerous container elements along with their inner payloads first (including SVG/MathML/template mXSS vectors).
        $raw = preg_replace('#<(script|style|svg|math|template|noscript|iframe|object|embed|applet|form|input|button|textarea|select|meta|link|base)\b[^>]*>.*?</\1>#is', '', $raw) ?? $raw;
        $raw = preg_replace('#<(script|style|svg|math|template|noscript|iframe|object|embed|applet|form|input|button|textarea|select|meta|link|base)\b[^>]*/?>#is', '', $raw) ?? $raw;

        $doc = new \DOMDocument('1.0', 'UTF-8');
        $prevErrors = libxml_use_internal_errors(true);
        $wrapped = '<?xml encoding="UTF-8"><div id="__cms_root__">' . $raw . '</div>';
        $doc->loadHTML($wrapped, LIBXML_HTML_NOIMPLIED | LIBXML_HTML_NODEFDTD);
        libxml_clear_errors();
        libxml_use_internal_errors($prevErrors);

        $root = $doc->getElementById('__cms_root__');
        if (!$root) {
            return e(strip_tags($raw));
        }

        self::sanitizeNode($root);

        $output = '';
        foreach ($root->childNodes as $child) {
            $output .= $doc->saveHTML($child);
        }

        return trim($output);
    }

    private static function sanitizeNode(\DOMNode $node): void
    {
        $children = [];
        foreach ($node->childNodes as $child) {
            $children[] = $child;
        }

        foreach ($children as $child) {
            if ($child instanceof \DOMComment) {
                $node->removeChild($child);
                continue;
            }
            if (!($child instanceof \DOMElement)) {
                continue;
            }

            $tag = strtolower($child->tagName);
            if (!in_array($tag, self::ALLOWED_TAGS, true)) {
                // Unwrap unknown elements to preserve text while dropping unsafe tags
                while ($child->firstChild) {
                    $node->insertBefore($child->firstChild, $child);
                }
                $node->removeChild($child);
                continue;
            }

            $allowedForTag = array_merge(
                self::ALLOWED_ATTRS['*'],
                self::ALLOWED_ATTRS[$tag] ?? []
            );

            $attrNames = [];
            foreach ($child->attributes as $attr) {
                $attrNames[] = $attr->name;
            }

            foreach ($attrNames as $name) {
                $lower = strtolower($name);
                if (str_starts_with($lower, 'on') || !in_array($lower, $allowedForTag, true)) {
                    $child->removeAttribute($name);
                    continue;
                }

                $val = trim($child->getAttribute($name));
                if ($lower === 'href' || $lower === 'src') {
                    if (!self::isSafeUrl($val, $lower === 'src')) {
                        $child->removeAttribute($name);
                    }
                } elseif ($lower === 'target') {
                    if ($val === '_blank') {
                        $child->setAttribute('rel', 'noopener noreferrer');
                    } else {
                        $child->removeAttribute('target');
                    }
                } elseif ($lower === 'style') {
                    $cleanStyle = self::sanitizeStyle($val);
                    if ($cleanStyle === '') {
                        $child->removeAttribute($name);
                    } else {
                        $child->setAttribute('style', $cleanStyle);
                    }
                }
            }

            self::sanitizeNode($child);
        }
    }

    private static function sanitizeStyle(string $style): string
    {
        if (preg_match('/(expression|javascript:|vbscript:|url\s*\(|@import|behavior\s*:)/i', $style)) {
            return '';
        }
        $safe = [];
        foreach (explode(';', $style) as $decl) {
            $parts = explode(':', $decl, 2);
            if (count($parts) !== 2) {
                continue;
            }
            $prop = strtolower(trim($parts[0]));
            $val = trim($parts[1]);
            if ($prop === '' || $val === '' || !in_array($prop, self::ALLOWED_STYLE_PROPS, true)) {
                continue;
            }
            if (preg_match('/[<>"`\\\\]/', $val)) {
                continue;
            }
            $safe[] = $prop . ': ' . $val;
        }
        return implode('; ', $safe);
    }

    private static function isSafeUrl(string $url, bool $isImage): bool
    {
        if ($url === '') {
            return false;
        }
        if (str_starts_with($url, '/') || str_starts_with($url, '#')) {
            return !str_starts_with($url, '//');
        }
        $normalized = strtolower(preg_replace('/[\x00-\x20]+/', '', $url) ?? '');
        if (str_starts_with($normalized, 'https://') || str_starts_with($normalized, 'http://')) {
            return true;
        }
        if (!$isImage && (str_starts_with($normalized, 'mailto:') || str_starts_with($normalized, 'tel:'))) {
            return true;
        }
        return false;
    }
}
