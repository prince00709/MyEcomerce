const fs = require('fs');
const ts = require('typescript');
const { extractAll } = require('./i18n-extract.cjs');

const dry = process.argv.includes('--dry');
let changedFiles = 0;
let changes = 0;

function isModuleLevel(node) {
  let p = node.parent;
  while (p) {
    if (ts.isFunctionLike(p)) return false;
    p = p.parent;
  }
  return true;
}

for (const f of extractAll()) {
  const { sf, text } = f;
  const replacements = [];
  let fn = 'tr';
  if (/(?:\b(?:const|let|var|function)\s+tr\b|\btr\s*[,)]\s*=>|\(\s*tr\s*[,)])/.test(text) && !text.includes('import { tr } from "@/lib/i18n"')) {
    fn = 'translateUi';
  }

  const active = f.items.filter(it => it.kind !== 'existing' && it.kind !== 'call');
  if (!active.length) continue;

  function propertyFor(node) {
    let child = node;
    let p = node.parent;
    while (p && ts.isParenthesizedExpression(p)) { child = p; p = p.parent; }
    if (p && ts.isPropertyAssignment(p) && p.initializer === child) return p;
    return null;
  }

  for (const it of active) {
    const n = it.node;
    let start = n.getStart(sf);
    let end = n.getEnd();
    let prop = null;
    if ((it.kind === 'prop' || it.kind === 'ternary' || it.kind === 'template') && isModuleLevel(n)) {
      prop = propertyFor(n);
      if (prop && (ts.isComputedPropertyName(prop.name) || prop.modifiers?.length)) prop = null;
    }

    const make = () => {
      let call;
      if (it.params) {
        const params = it.params.map(p => `${p.name}: ${render(p.node.getStart(sf), p.node.getEnd())}`).join(', ');
        call = `${fn}(${JSON.stringify(it.text)}, { ${params} })`;
      } else {
        call = `${fn}(${JSON.stringify(it.text)})`;
      }
      if (it.kind === 'jsx') {
        const raw = n.getText(sf);
        const leading = raw.match(/^\s*/)[0];
        const trailing = raw.match(/\s*$/)[0];
        const before = leading && !/[\r\n]/.test(leading) ? '{" "}' : '';
        const after = trailing && !/[\r\n]/.test(trailing) ? '{" "}' : '';
        return `${before}{${call}}${after}`;
      }
      if (it.kind === 'attr' && n.parent && ts.isJsxAttribute(n.parent)) {
        return `{${call}}`;
      }
      if (prop) {
        return `get ${prop.name.getText(sf)}() { return ${call}; }`;
      }
      return call;
    };

    if (prop) {
      start = prop.getStart(sf);
      end = prop.getEnd();
    }
    replacements.push({ start, end, make });

    if (it.option) {
      const opening = it.option;
      const pos = opening.tagName.getEnd();
      replacements.push({ start: pos, end: pos, make: () => ` value=${JSON.stringify(it.text)}` });
    }
  }

  function render(start, end) {
    const selected = replacements
      .filter(r => r.start >= start && r.end <= end)
      .sort((a, b) => a.start - b.start || b.end - a.end);
    let out = '';
    let cursor = start;
    for (const r of selected) {
      if (r.start < cursor) continue;
      out += text.slice(cursor, r.start) + r.make();
      cursor = r.end;
    }
    return out + text.slice(cursor, end);
  }

  let output = render(0, text.length);
  const importName = fn === 'tr' ? 'tr' : 'tr as translateUi';
  const already = sf.statements.some(s =>
    ts.isImportDeclaration(s) && s.moduleSpecifier.text === '@/lib/i18n' &&
    s.importClause?.namedBindings && ts.isNamedImports(s.importClause.namedBindings) &&
    s.importClause.namedBindings.elements.some(el => el.name.text === fn)
  );
  if (!already) {
    const imports = sf.statements.filter(ts.isImportDeclaration);
    const line = `import { ${importName} } from "@/lib/i18n";`;
    const eol = text.includes('\r\n') ? '\r\n' : '\n';
    if (imports.length) {
      // Imports precede all transformed content in this project; locate via reparsed output.
      const parsed = ts.createSourceFile(f.file, output, ts.ScriptTarget.Latest, true, f.file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
      const last = parsed.statements.filter(ts.isImportDeclaration).pop();
      output = output.slice(0, last.getEnd()) + eol + line + output.slice(last.getEnd());
    } else {
      const parsed = ts.createSourceFile(f.file, output, ts.ScriptTarget.Latest, true, f.file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
      const first = parsed.statements[0];
      if (first && ts.isExpressionStatement(first) && ts.isStringLiteral(first.expression)) {
        output = output.slice(0, first.getEnd()) + eol + line + output.slice(first.getEnd());
      } else {
        output = line + eol + output;
      }
    }
  }

  const parsed = ts.createSourceFile(f.file, output, ts.ScriptTarget.Latest, true, f.file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  if (parsed.parseDiagnostics.length > sf.parseDiagnostics.length) {
    console.error('Syntax error in', f.rel);
    for (const d of parsed.parseDiagnostics.slice(0, 3)) {
      console.error(ts.flattenDiagnosticMessageText(d.messageText, '\n'), parsed.getLineAndCharacterOfPosition(d.start).line + 1);
    }
    process.exitCode = 1;
    continue;
  }
  changedFiles++;
  changes += active.length;
  if (!dry) fs.writeFileSync(f.file, output);
}
console.log(JSON.stringify({ dry, changedFiles, changes }));
