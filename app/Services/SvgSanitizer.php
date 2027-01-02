<?php

namespace App\Services;

/**
 * Clean-room, zero-dependency SVG sanitizer using PHP's built-in DOMDocument.
 * Strips scripts, foreignObject, animations, event handlers, external references,
 * DTD/XXE entities, and unsafe CSS while preserving safe vector graphics.
 */
class SvgSanitizer
{
    private const ALLOWED_TAGS = [
        'svg', 'g', 'defs', 'title', 'desc',
        'path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon',
        'lineargradient', 'radialgradient', 'stop',
        'clippath', 'mask', 'pattern', 'symbol', 'use',
        'text', 'tspan', 'view',
    ];

    private const STRIP_WITH_CHILDREN = [
        'script', 'foreignobject', 'iframe', 'object', 'embed', 'applet',
        'animate', 'set', 'animatemotion', 'animatetransform', 'animatecolor',
        'handler', 'listener', 'style', 'link', 'meta', 'audio', 'video',
        'image', 'feimage', 'a',
    ];

    private const ALLOWED_ATTRS = [
        'id', 'class', 'xmlns', 'xmlns:xlink', 'version',
        'viewbox', 'width', 'height', 'x', 'y', 'x1', 'y1', 'x2', 'y2',
        'cx', 'cy', 'r', 'rx', 'ry', 'dx', 'dy', 'd', 'points',
        'fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width',
        'stroke-opacity', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray',
        'stroke-dashoffset', 'stroke-miterlimit', 'opacity', 'transform',
        'preserveaspectratio', 'clip-path', 'clip-rule', 'mask',
        'offset', 'stop-color', 'stop-opacity', 'gradientunits', 'gradienttransform',
        'spreadmethod', 'patternunits', 'patterntransform',
        'font-family', 'font-size', 'font-weight', 'font-style', 'text-anchor',
        'dominant-baseline', 'letter-spacing', 'role', 'aria-label', 'aria-hidden',
        'focusable', 'href', 'xlink:href', 'style',
    ];

    private const ALLOWED_STYLE_PROPS = [
        'fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width',
        'stroke-opacity', 'stroke-linecap', 'stroke-linejoin', 'opacity',
        'font-family', 'font-size', 'font-weight', 'text-anchor', 'display',
    ];

    /**
     * Sanitize an SVG string. Returns clean SVG XML or null if invalid/unsafe.
     */
    public static function sanitize(?string $rawSvg): ?string
    {
        $svg = trim((string) ($rawSvg ?? ''));
        if ($svg === '') {
            return null;
        }

        // Reject null bytes, DTDs, and XML entities (XXE / Billion Laughs protection)
        if (str_contains($svg, "\0") || preg_match('/<!\s*(DOCTYPE|ENTITY)\b/i', $svg)) {
            return null;
        }

        // Reject embedded PHP tags or script blocks immediately
        if (preg_match('/<\?(php|=)/i', $svg)) {
            return null;
        }

        // Strip XML processing instructions (e.g. <?xml-stylesheet ... ? >) except standard <?xml ... ? >
        $svg = preg_replace('/<\?(?!xml\b)[^>]*\?>/i', '', $svg) ?? $svg;

        $doc = new \DOMDocument('1.0', 'UTF-8');
        $doc->resolveExternals = false;
        $doc->substituteEntities = false;

        $prevErrors = libxml_use_internal_errors(true);
        $loaded = $doc->loadXML($svg, LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING);
        libxml_clear_errors();
        libxml_use_internal_errors($prevErrors);

        if (!$loaded || !$doc->documentElement) {
            return null;
        }

        if (strtolower($doc->documentElement->localName ?: $doc->documentElement->tagName) !== 'svg') {
            return null;
        }

        self::sanitizeElement($doc->documentElement);

        $clean = $doc->saveXML($doc->documentElement);
        if (!is_string($clean) || trim($clean) === '') {
            return null;
        }

        // Final defense-in-depth verification
        if (preg_match('/(<script\b|javascript:|vbscript:|data\s*:\s*text\/html|on[a-z]+\s*=)/i', $clean)) {
            return null;
        }

        return $clean;
    }

    private static function sanitizeElement(\DOMElement $element): void
    {
        // Sanitize attributes on this element
        $attrNodes = [];
        foreach ($element->attributes as $attr) {
            $attrNodes[] = $attr;
        }

        foreach ($attrNodes as $attr) {
            $name = strtolower($attr->nodeName);
            $local = strtolower($attr->localName ?: $attr->nodeName);
            $value = trim((string) $attr->nodeValue);

            if (str_starts_with($local, 'on') || str_starts_with($name, 'on')) {
                $element->removeAttributeNode($attr);
                continue;
            }

            if (!in_array($name, self::ALLOWED_ATTRS, true) && !in_array($local, self::ALLOWED_ATTRS, true)) {
                $element->removeAttributeNode($attr);
                continue;
            }

            // Only allow internal fragment (#id) references in href / xlink:href
            if ($name === 'href' || $name === 'xlink:href' || $local === 'href') {
                if (!preg_match('/^#[A-Za-z_][A-Za-z0-9_.:-]*$/', $value)) {
                    $element->removeAttributeNode($attr);
                    continue;
                }
            }

            // Reject external url(...) or javascript: inside presentation attributes (fill, stroke, clip-path, mask)
            if (preg_match('/(javascript:|vbscript:|data:|expression\s*\()/i', $value)) {
                $element->removeAttributeNode($attr);
                continue;
            }
            if (preg_match('/url\s*\(([^)]+)\)/i', $value, $m)) {
                $target = trim($m[1], " \t\n\r\0\x0B'\"");
                if (!preg_match('/^#[A-Za-z_][A-Za-z0-9_.:-]*$/', $target)) {
                    $element->removeAttributeNode($attr);
                    continue;
                }
            }

            if ($local === 'style') {
                $cleanStyle = self::sanitizeStyle($value);
                if ($cleanStyle === '') {
                    $element->removeAttributeNode($attr);
                } else {
                    $attr->nodeValue = $cleanStyle;
                }
            }
        }

        // Sanitize children
        $children = [];
        foreach ($element->childNodes as $child) {
            $children[] = $child;
        }

        foreach ($children as $child) {
            if ($child instanceof \DOMComment || $child instanceof \DOMProcessingInstruction || $child instanceof \DOMCdataSection) {
                $element->removeChild($child);
                continue;
            }

            if (!($child instanceof \DOMElement)) {
                continue;
            }

            $tag = strtolower($child->localName ?: $child->tagName);
            if (in_array($tag, self::STRIP_WITH_CHILDREN, true) || !in_array($tag, self::ALLOWED_TAGS, true)) {
                $element->removeChild($child);
                continue;
            }

            self::sanitizeElement($child);
        }
    }

    private static function sanitizeStyle(string $style): string
    {
        if (preg_match('/(expression|javascript:|vbscript:|data:|@import|behavior\s*:)/i', $style)) {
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
            if (preg_match('/url\s*\(([^)]+)\)/i', $val, $m)) {
                $target = trim($m[1], " \t\n\r\0\x0B'\"");
                if (!preg_match('/^#[A-Za-z_][A-Za-z0-9_.:-]*$/', $target)) {
                    continue;
                }
            }
            $safe[] = $prop . ': ' . $val;
        }

        return implode('; ', $safe);
    }
}
