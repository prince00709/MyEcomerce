const fs = require('fs');
const path = require('path');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(tsx|ts)$/.test(e.name) && !e.name.endsWith('.d.ts')) out.push(p);
  }
  return out;
}
const arabic = /[\u0600-\u06FF]/;
const uiAttrs = new Set([
  'placeholder', 'title', 'aria-label', 'alt', 'label', 'subtitle', 'description', 'heading',
  'text', 'message', 'confirmText', 'cancelText', 'confirmLabel', 'cancelLabel', 'emptyText',
  'emptyMessage', 'helperText', 'hint', 'tooltip', 'buttonText', 'actionLabel', 'help',
  'aria-description', 'aria-title', 'eyebrow', 'badge', 'caption', 'emptyTitle', 'emptyDescription',
  'submitLabel', 'submitText', 'searchPlaceholder', 'loadingText', 'error', 'success', 'note'
]);
const uiProps = new Set([
  'label', 'title', 'subtitle', 'description', 'placeholder', 'hint', 'message', 'heading',
  'text', 'tooltip', 'emptyText', 'emptyMessage', 'helperText', 'help', 'confirmText',
  'cancelText', 'confirmLabel', 'cancelLabel', 'buttonText', 'actionLabel', 'caption',
  'summary', 'eyebrow', 'desc', 'header', 'emptyTitle', 'emptyDescription', 'note',
  'labelEn', 'titleEn', 'descriptionEn', 'textEn', 'subtitleEn', 'shortLabel', 'cta',
  'ctaLabel', 'ctaText', 'confirmButtonText', 'cancelButtonText', 'buttonLabel', 'tagline'
]);

function slug(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}
function isText(s) {
  if (!s) return false;
  const v = s.trim();
  if (v.length < 2 || !/[A-Za-z]{2}/.test(v) || arabic.test(v)) return false;
  if (/^(https?:|\/|#|\.|@|[a-z]+:\/\/)/i.test(v)) return false;
  if (/^(SKU|SKUs|OEM|OES|B2B|B2C|API|URL|ID|PDF|CSV|JSON|AI|POS|OTP|RFQ|VAT|SAR|BDT|USD|AED|EUR|HTTP|HTTPS|SQL|CSS|HTML|SEO|FAQ|FAQs|QR|VIN|GPS|SMS|ERP|CRM|LTS|LTR|RTL|ecomerceNext|EcommerceNext|Google|Facebook|Instagram|WhatsApp|YouTube|TikTok|LinkedIn|Twitter|X|Stripe|PayPal|bKash|Nagad|SSLCommerz|Mada|Apple|Amazon|Toyota|Nissan|Honda|Hyundai|Kia|Ford|BMW|Audi|Lexus|Mercedes-Benz|Mitsubishi|Mazda|Chevrolet|GMC|Jeep|Kia|OpenAI|Gemini|Claude|GPT|Ollama|DeepSeek|DeepSeek)$/.test(v)) return false;
  if (/^[A-Z0-9_\-./]+$/.test(v) && v.length <= 5) return false;
  if (/[{}<>;=]|=>/.test(v)) return false;
  if (/^[a-z0-9_-]+$/.test(v)) return false;
  if (/^[a-z0-9-]+(?:\s+[a-z0-9:![\]\/.#%-]+)+$/.test(v) && /(?:flex|grid|text-|bg-|px-|py-|rounded|border|w-|h-|items-|justify-)/.test(v)) return false;
  if (/^[\w.+-]+@[\w-]+\.[\w.]+$/.test(v)) return false;
  if (/^\d/.test(v) && !/\s/.test(v)) return false;
  return true;
}
function literal(n) {
  return n && (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) ? n.text : null;
}
function unwrap(n) {
  while (n && ts.isParenthesizedExpression(n)) n = n.expression;
  return n;
}
function isArabicTest(n) {
  const s = n.getText();
  return /^(?:isArabic|arabic|isAr|ar|rtl|isRtl)$/.test(s) || /^(?:props|ctx|context|app)\.isArabic$/.test(s);
}
function paramName(expr, index, used) {
  let s = expr.getText();
  const m = s.match(/([A-Za-z_][A-Za-z0-9_]*)\s*(?:\?\.|\.)?([A-Za-z_][A-Za-z0-9_]*)?$/);
  let name = 'value' + index;
  const ids = s.match(/[A-Za-z_][A-Za-z0-9_]*/g);
  if (ids && ids.length) {
    const ignored = new Set(['length', 'toString', 'toFixed', 'toLocaleString', 'toUpperCase', 'toLowerCase', 'String', 'Number', 'Math', 'round', 'trim', 'slice', 'join', 'map', 'filter']);
    const useful = ids.filter(x => !ignored.has(x));
    if (useful.length) name = useful[useful.length - 1];
  }
  void m;
  name = name.replace(/[^A-Za-z0-9_]/g, '');
  if (!/^[A-Za-z]/.test(name) || name === 'plural') name = 'value' + index;
  let base = name, i = 2;
  while (used.has(name)) name = base + i++;
  used.add(name);
  return name;
}
function templateInfo(n, sf) {
  const used = new Set();
  const params = [];
  let text = n.head.text;
  n.templateSpans.forEach((span, i) => {
    const name = paramName(span.expression, i, used);
    text += '{' + name + '}' + span.literal.text;
    params.push({ name, node: span.expression });
  });
  void sf;
  return { text, params };
}
function isTemplateText(n) {
  if (!ts.isTemplateExpression(n)) return false;
  const raw = n.head.text + n.templateSpans.map(s => ' ' + s.literal.text).join('');
  if (!/[A-Za-z]{2,}/.test(raw)) return false;
  if (/^\s*(?:https?:|\/|#|\.|data:)/.test(raw)) return false;
  if (/(?:^|\s)(?:flex|grid|hidden|inline-flex|items-center|justify-|text-|bg-|px-|py-|rounded|border-|w-|h-|hover:)/.test(raw)) return false;
  if (/[{}<>;=]/.test(raw)) return false;
  if (/[?&][a-z_]+=/i.test(raw)) return false;
  return /[A-Za-z]{2,}\s|\s[A-Za-z]{2,}|^[A-Z][a-z]+/.test(raw);
}
function arabicTemplate(en, ar, sf) {
  // Map Arabic template expressions to English placeholders by expression text.
  if (!ts.isTemplateExpression(ar)) return literal(ar) || '';
  const info = templateInfo(en, sf);
  let out = ar.head.text;
  for (const span of ar.templateSpans) {
    const found = info.params.find(p => p.node.getText(sf) === span.expression.getText(sf));
    if (!found) return '';
    out += '{' + found.name + '}' + span.literal.text;
  }
  return out;
}

function collect(file, sf) {
  const items = [];
  function add(node, text, kind, extra = {}) {
    items.push({ node, text, kind, ...extra });
  }
  function addTextNode(n, kind, extra = {}) {
    n = unwrap(n);
    if (!n) return false;
    const v = literal(n);
    if (v !== null) {
      if (isText(v)) {
        add(n, v, kind, extra);
        return true;
      }
      return false;
    }
    if (ts.isTemplateExpression(n) && isTemplateText(n)) {
      const info = templateInfo(n, sf);
      add(n, info.text, 'template', { ...extra, params: info.params, context: kind });
      return true;
    }
    return false;
  }
  function displayBranches(n, kind, extra = {}) {
    n = unwrap(n);
    if (!n) return;
    if (addTextNode(n, kind, extra)) return;
    if (ts.isConditionalExpression(n)) {
      if (isArabicTest(n.condition) || (ts.isPrefixUnaryExpression(n.condition) && isArabicTest(n.condition.operand))) {
        visit(n);
        return;
      }
      visit(n.condition);
      displayBranches(n.whenTrue, kind, extra);
      displayBranches(n.whenFalse, kind, extra);
      return;
    }
    if (ts.isBinaryExpression(n)) {
      const op = n.operatorToken.kind;
      if (op === ts.SyntaxKind.BarBarToken || op === ts.SyntaxKind.QuestionQuestionToken) {
        displayBranches(n.left, kind, extra);
        displayBranches(n.right, kind, extra);
        return;
      }
      if (op === ts.SyntaxKind.AmpersandAmpersandToken) {
        visit(n.left);
        displayBranches(n.right, kind, extra);
        return;
      }
    }
    visit(n);
  }

  function visit(n) {
    if (ts.isImportDeclaration(n) || ts.isTypeNode(n) || ts.isInterfaceDeclaration(n) || ts.isTypeAliasDeclaration(n)) return;

    if (ts.isJsxElement(n)) {
      const tag = n.openingElement.tagName.getText(sf);
      if (tag === 'code' || tag === 'pre' || tag === 'script' || tag === 'style') return;
    }

    if (ts.isConditionalExpression(n)) {
      let ar = null, en = null;
      if (isArabicTest(n.condition)) { ar = unwrap(n.whenTrue); en = unwrap(n.whenFalse); }
      else if (ts.isPrefixUnaryExpression(n.condition) && n.condition.operator === ts.SyntaxKind.ExclamationToken && isArabicTest(n.condition.operand)) {
        ar = unwrap(n.whenFalse); en = unwrap(n.whenTrue);
      }
      if (ar && en) {
        const a = literal(ar), e = literal(en);
        const arText = a !== null ? a : ts.isTemplateExpression(ar) ? ar.getText(sf) : '';
        if (e !== null && (arabic.test(arText) || ((ts.isJsxExpression(n.parent) || ts.isJsxAttribute(n.parent)) && isText(e)))) {
          if (e.trim() && /[A-Za-z]/.test(e)) {
            add(n, e, 'ternary', { ar: a || '' });
            return;
          }
        }
        if (ts.isTemplateExpression(en) && arabic.test(arText)) {
          const info = templateInfo(en, sf);
          add(n, info.text, 'template', { ar: arabicTemplate(en, ar, sf), params: info.params, context: 'ternary' });
          return;
        }
      }
    }

    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && ['t', 'tr'].includes(n.expression.text) && n.arguments.length >= 1) {
      const e = literal(n.arguments[0]);
      if (e !== null) {
        add(n, e, n.expression.text === 'tr' ? 'existing' : 'call', { ar: literal(n.arguments[1]) || '' });
        for (const arg of n.arguments.slice(1)) {
          if (ts.isObjectLiteralExpression(arg)) ts.forEachChild(arg, visit);
        }
        return;
      }
      if (ts.isTemplateExpression(n.arguments[0])) {
        const info = templateInfo(n.arguments[0], sf);
        add(n, info.text, 'template', { params: info.params, context: 'call' });
        return;
      }
    }

    if (ts.isJsxText(n)) {
      const raw = n.getText(sf);
      let v = raw.replace(/\s+/g, ' ').trim();
      const decoded = v.replace(/&(?:amp|nbsp|quot|apos|lt|gt|#39|#x27);/g, m => ({
        '&amp;': '&', '&nbsp;': ' ', '&quot;': '"', '&apos;': "'", '&lt;': '<', '&gt;': '>', '&#39;': "'", '&#x27;': "'"
      })[m]);
      if (isText(decoded) && !/&[a-zA-Z0-9#]+;/.test(decoded)) {
        const parent = n.parent;
        if (parent && ts.isJsxElement(parent) && parent.openingElement.tagName.getText(sf) === 'option') {
          const hasValue = parent.openingElement.attributes.properties.some(p => ts.isJsxAttribute(p) && p.name.getText(sf) === 'value');
          if (!hasValue) {
            add(n, decoded, 'jsx', { option: parent.openingElement });
            return;
          }
        }
        add(n, decoded, 'jsx');
      }
      return;
    }

    if (ts.isJsxAttribute(n) && n.initializer) {
      const name = n.name.getText(sf);
      if (uiAttrs.has(name)) {
        const init = ts.isJsxExpression(n.initializer) ? n.initializer.expression : n.initializer;
        if (init) displayBranches(init, 'attr', { attr: n });
        return;
      }
      if (['className', 'href', 'src', 'id', 'key', 'name', 'type', 'value', 'defaultValue', 'style', 'dir', 'lang', 'htmlFor'].includes(name)) {
        // Still translate bilingual expressions nested in these attributes only when relevant.
        if (name === 'className' || name === 'href' || name === 'src' || name === 'id' || name === 'key' || name === 'style') return;
      }
    }

    if (ts.isJsxExpression(n) && n.expression && (ts.isJsxElement(n.parent) || ts.isJsxFragment(n.parent))) {
      displayBranches(n.expression, 'expr');
      return;
    }

    if (ts.isPropertyAssignment(n)) {
      const name = n.name.getText(sf).replace(/['"]/g, '');
      if (uiProps.has(name)) {
        const init = unwrap(n.initializer);
        if (literal(init) !== null || ts.isTemplateExpression(init)) {
          if (addTextNode(init, 'prop', { property: n })) return;
        }
      }
    }

    if (ts.isCallExpression(n)) {
      const callee = n.expression.getText(sf);
      if (/^(?:notify|toast|notifySuccess|notifyError|notifyInfo|notifyWarning|alert|window\.alert|confirm|window\.confirm|setError|setErrors|setMessage|setSuccess|setSuccessMessage|setErrorMessage|setFormError|setStatusMessage)(?:\.(?:success|error|warning|warn|info|loading))?$/.test(callee)) {
        n.arguments.forEach((arg, i) => {
          if (i === 0 || /^(notifySuccess|notifyError|notifyInfo|notifyWarning)$/.test(callee)) displayBranches(arg, 'notify');
          else visit(arg);
        });
        return;
      }
      if (callee === 'getApiErrorMessage' && n.arguments[1]) {
        visit(n.arguments[0]);
        displayBranches(n.arguments[1], 'expr');
        return;
      }
    }
    ts.forEachChild(n, visit);
  }
  visit(sf);
  collectAdditional(sf, items);
  return items;
}

function collectAdditional(sf, items) {
  const file = sf.fileName.replace(/\\/g, '/');
  const extraProps = new Set([
    'saveLabel', 'bestFor', 'fieldLabel', 'headlineTop', 'headlineAccent',
    'outOfStockLabel', 'ariaLabel', 'leftBgAlt', 'rightBgAlt'
  ]);
  if (file.endsWith('/admin/settings/page.tsx')) extraProps.add('body');
  if (/HomepageCinematicScrollSections|HomepageTemplateLayouts|NapaProHomepage|homepage-demo-data/.test(file)) {
    ['tag', 'badge', 'quote', 'role', 'specialty'].forEach(p => extraProps.add(p));
  }
  if (file.endsWith('/homepage-demo-data.ts') || file.endsWith('/ProductCard3DDemo.tsx') ||
      /website\/(appearance|footer|header)\/page\.tsx/.test(file) || file.endsWith('/admin/dashboard/page.tsx')) {
    extraProps.add('name');
  }
  if (file.endsWith('/admin/dashboard/page.tsx')) extraProps.add('date');
  if (file.endsWith('/website/homepage-settings/page.tsx')) extraProps.add('group');
  if (file.endsWith('/AppearanceFormControls.tsx')) extraProps.add('*');
  if (file.endsWith('/ContentTranslationsPanel.tsx')) extraProps.add('*');

  function acceptable(v) {
    if (!v || v.length < 2) return false;
    const s = v.trim();
    if (!/[A-Za-z]{2}/.test(s) || arabic.test(s) || /[\u0980-\u09FF]/.test(s)) return false;
    if (/^(https?:|\/|#|@)/.test(s)) return false;
    if (/[{}]|<\/?[a-z]/i.test(s) && !/<\/body>/.test(s)) return false;
    if (/rgba?\(|linear-gradient|\d+px/.test(s)) return false;
    if (/^[\w.+-]+@[\w-]+\.[\w.]+$/.test(s) || /X{5,}/.test(s)) return false;
    if (/(?:^|\s)(?:bg-|text-|ring-|focus:)/.test(s)) return false;
    if (s === 'useApp must be used inside AppProviders') return false;
    if (file.endsWith('/ContentTranslationsPanel.tsx') && s === 'English') return false;
    if (/^[a-z0-9_./-]+$/.test(s)) return false;
    if (/^(SKU|SKUs|OEM|OES|B2B|API|URL|ID|PDF|CSV|JSON|AI|POS|OTP|RFQ|VAT|SAR|BDT|USD|ecomerceNext)$/.test(s)) return false;
    return true;
  }

  function add(n, kind = 'expr', extra = {}) {
    n = unwrap(n);
    if (!n) return;
    if (ts.isConditionalExpression(n)) {
      const cond = n.condition.getText(sf);
      if (/\b(lang|locale|isArabic|isAr)\b/.test(cond)) return;
      add(n.whenTrue, kind, extra);
      add(n.whenFalse, kind, extra);
      return;
    }
    if (ts.isBinaryExpression(n) && [ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(n.operatorToken.kind)) {
      add(n.right, kind, extra);
      return;
    }
    if (ts.isTemplateExpression(n) && isTemplateText(n)) {
      if (items.some(i => n.getStart(sf) < i.node.getEnd() && i.node.getStart(sf) < n.getEnd())) return;
      const info = templateInfo(n, sf);
      items.push({ node: n, text: info.text, kind: 'template', params: info.params, context: kind, ...extra });
      return;
    }
    const v = literal(n);
    if (v === null || !acceptable(v)) return;
    if (items.some(i => n.getStart(sf) < i.node.getEnd() && i.node.getStart(sf) < n.getEnd())) return;
    items.push({ node: n, text: v, kind, ...extra });
  }

  function visit(n) {
    if (ts.isImportDeclaration(n) || ts.isTypeNode(n) || ts.isInterfaceDeclaration(n) || ts.isTypeAliasDeclaration(n)) return;

    if (ts.isJsxText(n)) {
      const v = n.getText(sf).replace(/\s+/g, ' ').trim();
      if (acceptable(v) && !/&[a-zA-Z0-9#]+;/.test(v) && !/^[\d\s.,:%+\-/]+$/.test(v) && isText(v) === false) {
        // Include labels skipped only because they contain comparison or punctuation characters.
        if (/[;=<>]/.test(v) && /\s/.test(v)) {
          const parent = n.parent;
          const extra = {};
          if (parent && ts.isJsxElement(parent) && parent.openingElement.tagName.getText(sf) === 'option' &&
              !parent.openingElement.attributes.properties.some(p => ts.isJsxAttribute(p) && p.name.getText(sf) === 'value')) {
            extra.option = parent.openingElement;
          }
          if (!items.some(i => i.node === n)) items.push({ node: n, text: v, kind: 'jsx', ...extra });
        }
      }
      return;
    }

    if (ts.isJsxAttribute(n) && n.initializer) {
      const name = n.name.getText(sf);
      if (uiAttrs.has(name) || extraProps.has(name) || /(Label|Title|Placeholder|Tooltip|Alt)$/.test(name) && name !== 'labelEn') {
        const init = ts.isJsxExpression(n.initializer) ? n.initializer.expression : n.initializer;
        if (init && literal(unwrap(init)) !== null) {
          const v = literal(unwrap(init));
          if (!isText(v) || !uiAttrs.has(name)) {
            // Keep existing brand and acronym exclusions.
            if (!/^(SKU|ID|API|PDF|CSV|JSON|AI|SAR|BDT|USD)$/.test(v) && (v.length > 1) &&
                (!/^[A-Z0-9_\-./]+$/.test(v) || v.length > 5)) {
              add(init, 'attr', { attr: n });
            }
          }
        }
      }
      if (name === 'name' && n.parent && /^(Bar|Line|Area|Pie|Radar|Scatter)$/.test(n.parent.parent?.tagName?.getText(sf) || '')) {
        add(n.initializer, 'attr', { attr: n });
      }
    }

    if (ts.isJsxExpression(n) && n.expression && (ts.isJsxElement(n.parent) || ts.isJsxFragment(n.parent))) {
      const e = unwrap(n.expression);
      if (ts.isConditionalExpression(e) && !isArabicTest(e.condition)) {
        for (const branch of [e.whenTrue, e.whenFalse]) {
          const v = literal(unwrap(branch));
          if (v && /^[A-Z]{4,}$/.test(v) && !/^(HTML|HTTP|JSON|JPEG)$/.test(v)) add(branch);
        }
      }
    }

    if (ts.isPropertyAssignment(n)) {
      const name = n.name.getText(sf).replace(/['"]/g, '');
      if (extraProps.has(name) || extraProps.has('*')) {
        const v = literal(unwrap(n.initializer));
        if (v !== null) {
          if (file.endsWith('/homepage-demo-data.ts') && name === 'name') {
            const obj = n.parent;
            const isTranslatable = obj.properties?.some(p => p.name && p.name.getText(sf) === 'name_ar');
            if (isTranslatable) add(n.initializer, 'prop', { property: n });
          } else {
            add(n.initializer, 'prop', { property: n });
          }
        }
      } else if (uiProps.has(name)) {
        const init = unwrap(n.initializer);
        if (ts.isConditionalExpression(init) || ts.isBinaryExpression(init)) {
          add(init, 'expr');
        } else {
          const v = literal(init);
          if (v !== null && !isText(v) && /[;=<>]/.test(v)) add(init, 'prop', { property: n });
        }
      }
    }

    if (ts.isNewExpression(n) && n.expression.getText(sf) === 'Error' && n.arguments?.[0]) {
      const arg = unwrap(n.arguments[0]);
      if (literal(arg) !== null && /\s/.test(literal(arg))) add(arg);
    }

    if (ts.isCallExpression(n)) {
      const callee = n.expression.getText(sf);
      if (/^z\..*\.(min|max|email|regex|nonempty|refine|length)$/.test(callee) || callee === 'renderUploadCard') {
        n.arguments.forEach(a => {
          const v = literal(unwrap(a));
          if (v !== null && /\s/.test(v)) add(a);
        });
      }
      if (/export.*csv|exportRowsToCsv|downloadCsv|exportCsv/i.test(callee)) {
        n.arguments.forEach(a => {
          if (ts.isArrayLiteralExpression(a)) a.elements.forEach(el => add(el));
        });
      }
    }

    if (ts.isBindingElement(n) && n.initializer) {
      const name = n.name.getText(sf);
      if (uiAttrs.has(name) || uiProps.has(name) || extraProps.has(name)) add(n.initializer);
    }

    if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
      const left = n.left.getText(sf);
      if (/(errors?|Errors?)(\.|\[)/.test(left)) add(n.right);
    }

    if (ts.isReturnStatement(n) && n.expression && literal(unwrap(n.expression)) !== null) {
      let fn = n.parent;
      while (fn && !ts.isFunctionLike(fn)) fn = fn.parent;
      const name = fn?.name?.getText(sf) || '';
      if (/^(formatPaymentMethod|formatWatermarkPosition)$/.test(name) ||
          (file.endsWith('/admin/ai/reports/page.tsx') && /[.!?]$/.test(literal(unwrap(n.expression))))) {
        add(n.expression);
      }
    }
    ts.forEachChild(n, visit);
  }
  visit(sf);
}
function extractAll() {
  const result = [];
  for (const file of walk(path.join(root, 'src'))) {
    const rel = path.relative(root, file).replace(/\\/g, '/');
    if (rel.startsWith('src/lib/i18n') || rel.startsWith('src/i18n/') || rel.startsWith('src/test/')) continue;
    const text = fs.readFileSync(file, 'utf8');
    const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    result.push({ file, rel, text, sf, items: collect(file, sf) });
  }
  return result;
}
module.exports = { root, walk, slug, isText, extractAll, arabic };
if (require.main === module) {
  const all = extractAll();
  const catalog = {};
  const counts = {};
  for (const f of all) for (const it of f.items) {
    counts[it.kind] = (counts[it.kind] || 0) + 1;
    const key = it.text.trim();
    if (!catalog[key]) catalog[key] = { en: key, ar: (it.ar || '').trim(), files: [] };
    if (it.ar && !catalog[key].ar) catalog[key].ar = it.ar.trim();
    if (!catalog[key].files.includes(f.rel)) catalog[key].files.push(f.rel);
  }
  const out = process.argv[2] || path.join(require('os').tmpdir(), 'i18n-extracted.json');
  fs.writeFileSync(out, JSON.stringify(catalog, null, 2));
  console.log(JSON.stringify({ counts, unique: Object.keys(catalog).length, chars: Object.keys(catalog).join('').length, out }));
}
