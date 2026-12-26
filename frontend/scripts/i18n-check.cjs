const fs = require('fs');
const path = require('path');
const { extractAll, root } = require('./i18n-extract.cjs');
const { placeholders, samePlaceholders } = require('./i18n-catalog.cjs');

const repo = path.resolve(root, '..');
const read = p => JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, ''));
const languages = ['en', 'bd', 'sa'];
const catalogs = {};
const report = {
  missing: [],
  mismatchedPlaceholders: [],
  untranslatedUi: [],
  outOfSync: []
};

for (const lang of languages) {
  catalogs[lang] = read(path.join(root, 'src/i18n', lang + '.json'));
}

const keys = new Set(languages.flatMap(lang => Object.keys(catalogs[lang])));
for (const key of keys) {
  for (const lang of languages) {
    const value = catalogs[lang][key];
    if (typeof value !== 'string' || !value.trim()) {
      report.missing.push({ key, language: lang });
      continue;
    }
    const source = catalogs.en[key] || key;
    if (!samePlaceholders(source, value)) {
      report.mismatchedPlaceholders.push({
        key,
        language: lang,
        expected: placeholders(source),
        actual: placeholders(value)
      });
    }
  }
}

for (const lang of languages) {
  const backend = read(path.join(repo, 'resources/lang/trilingual', lang + '.json'));
  for (const key of new Set([...Object.keys(catalogs[lang]), ...Object.keys(backend)])) {
    if (catalogs[lang][key] !== backend[key]) report.outOfSync.push({ key, language: lang });
  }
}

for (const file of extractAll()) {
  for (const item of file.items) {
    const key = item.text.trim();
    const line = file.sf.getLineAndCharacterOfPosition(item.node.getStart(file.sf)).line + 1;
    if (item.kind !== 'existing' && item.kind !== 'call') {
      report.untranslatedUi.push({ file: file.rel, line, text: key, reason: 'hardcoded' });
    } else if (!Object.prototype.hasOwnProperty.call(catalogs.en, key)) {
      report.missing.push({ key, language: 'en', file: file.rel, line });
    }
  }
}

const content = read(path.join(repo, 'resources/lang/trilingual/content.json'));
for (const [key, values] of Object.entries(content)) {
  for (const lang of ['bd', 'sa']) {
    if (!values || typeof values[lang] !== 'string' || !values[lang].trim()) {
      report.missing.push({ key: key.slice(0, 160), language: lang, section: 'content' });
    }
  }
}

const counts = Object.fromEntries(Object.entries(report).map(([name, list]) => [name, list.length]));
if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ entries: keys.size, content: Object.keys(content).length, counts, ...report }, null, 2));
} else {
  console.log(`Translation coverage: ${keys.size} UI entries, ${Object.keys(content).length} content entries.`);
  for (const [name, list] of Object.entries(report)) {
    console.log(`${name}: ${list.length}`);
    for (const item of list.slice(0, 50)) console.log('  ' + JSON.stringify(item));
    if (list.length > 50) console.log(`  ... ${list.length - 50} more (use --json for the full report)`);
  }
}
if (Object.values(counts).some(count => count > 0)) process.exitCode = 1;
