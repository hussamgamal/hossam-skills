#!/usr/bin/env node
// i18n-scan: static translation check for Laravel (+ Filament, + nwidart modules). No dependencies.
// Finds keys used in code that are missing in a locale, keys defined twice (one silently wins,
// also twice inside the same file),
// locale files out of sync, and hard-coded UI strings in Filament code.
//
// Usage: node i18n-scan.mjs [--root .] [--config flow-test.i18n.json] [--out .flow-test] [--max-items 20]
// Exit code: 0 clean, 1 problems found, 2 error.
//
// Optional config (paths relative to --root):
// {
//   "locales": ["ar", "en"],          // default: every locale found in lang dirs
//   "sourceLocale": "en",             // JSON keys may be missing here (the key is the English text)
//   "sourceDirs": ["app", "Modules", "resources/views", "routes"],
//   "langDirs": ["lang", "resources/lang", "Modules/*/lang", "Modules/*/resources/lang"],
//   "derived": [ { "pattern": "static string \\$title = '([^']+)'",
//                  "keys": ["{ucfirst}", { "key": "{plural}", "unlessMethods": ["getPluralLabel", "getNavigationLabel"] }] } ],
//                  // a key is skipped when the same file overrides every method in unlessMethods
//   "allowHardcoded": ["ID", "URL"]
// }

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const argv = process.argv.slice(2);
const opt = (n, d) => {
  const i = argv.indexOf(`--${n}`);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : d;
};
const root = path.resolve(opt('root', '.'));
const cfgFile = path.resolve(root, opt('config', 'flow-test.i18n.json'));
const cfg = fs.existsSync(cfgFile) ? JSON.parse(fs.readFileSync(cfgFile, 'utf8')) : {};
const outDir = path.resolve(root, opt('out', '.flow-test'));
const maxItems = Number(opt('max-items', 20));
const sourceLocale = cfg.sourceLocale ?? 'en';
const SKIP = new Set(['vendor', 'node_modules', 'storage', '.git', 'public', 'bootstrap', 'tests', 'database']);

// ---------- files ----------
function expand(pattern) {
  const parts = pattern.split('/');
  let bases = [root];
  for (const part of parts) {
    const next = [];
    for (const b of bases) {
      if (part === '*') {
        if (fs.existsSync(b)) for (const d of fs.readdirSync(b, { withFileTypes: true })) if (d.isDirectory()) next.push(path.join(b, d.name));
      } else next.push(path.join(b, part));
    }
    bases = next;
  }
  return bases.filter((p) => fs.existsSync(p));
}

function walk(dir, out = []) {
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(d.name) || d.name.startsWith('.')) continue;
    const p = path.join(dir, d.name);
    if (d.isDirectory()) walk(p, out);
    else if (d.name.endsWith('.php')) out.push(p);
  }
  return out;
}

const rel = (p) => path.relative(root, p).replaceAll('\\', '/');

// ---------- definitions ----------
const langDirs = (cfg.langDirs ?? ['lang', 'resources/lang', 'Modules/*/lang', 'Modules/*/resources/lang']).flatMap(expand);
const json = new Map(); // locale -> key -> [{ value, file }]
const groups = new Map(); // locale -> "ns::file.key" | "file.key" -> file
const groupFiles = new Set(); // "ns::file" | "file"
const localesFound = new Set();
let phpOk = true;

// Top-level [key, value] pairs in file order, duplicates kept (JSON.parse keeps only the last one).
function jsonEntries(text) {
  const out = [];
  let i = text.indexOf('{') + 1;
  const skipWs = () => {
    while (i < text.length && /[\s,]/.test(text[i])) i++;
  };
  const readString = () => {
    const start = i++;
    while (text[i] !== '"') i += text[i] === '\\' ? 2 : 1;
    return text.slice(start, ++i);
  };
  for (skipWs(); i < text.length && text[i] === '"'; skipWs()) {
    const key = JSON.parse(readString());
    while (text[i] !== ':') i++;
    i++;
    while (/\s/.test(text[i])) i++;
    const start = i;
    let depth = 0;
    for (; i < text.length; i++) {
      const c = text[i];
      if (c === '"') {
        readString();
        i--;
      } else if (c === '{' || c === '[') depth++;
      else if (c === '}' || c === ']') {
        if (depth === 0) break;
        depth--;
      } else if (c === ',' && depth === 0) break;
    }
    out.push([key, JSON.parse(text.slice(start, i).trim())]);
  }
  return out;
}

function flatten(obj, prefix, out) {
  for (const [k, v] of Object.entries(obj ?? {})) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object') flatten(v, key, out);
    else out.push(key);
  }
  return out;
}

for (const dir of langDirs) {
  const moduleMatch = rel(dir).match(/^Modules\/([^/]+)\//);
  const ns = moduleMatch ? moduleMatch[1].toLowerCase() : null;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isFile() && entry.name.endsWith('.json')) {
      const locale = entry.name.slice(0, -5);
      localesFound.add(locale);
      let entries = [];
      try {
        const text = fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '');
        JSON.parse(text);
        entries = jsonEntries(text);
      } catch (e) {
        console.error(`Invalid JSON: ${rel(p)}: ${e.message}`);
        process.exit(2);
      }
      const map = json.get(locale) ?? json.set(locale, new Map()).get(locale);
      for (const [k, v] of entries) (map.get(k) ?? map.set(k, []).get(k)).push({ value: v, file: rel(p) });
    } else if (entry.isDirectory() && /^[a-z]{2}([_-][A-Za-z]{2})?$/.test(entry.name)) {
      const locale = entry.name;
      if (locale === 'vendor') continue;
      localesFound.add(locale);
      for (const f of fs.readdirSync(p).filter((n) => n.endsWith('.php'))) {
        const file = f.slice(0, -4);
        const prefix = ns ? `${ns}::${file}` : file;
        groupFiles.add(prefix);
        let keys = [];
        if (phpOk) {
          try {
            const out = execFileSync('php', ['-r', 'echo json_encode(require $argv[1]);', path.join(p, f)], { encoding: 'utf8' });
            keys = flatten(JSON.parse(out), prefix, []);
          } catch {
            phpOk = false;
          }
        }
        const map = groups.get(locale) ?? groups.set(locale, new Map()).get(locale);
        keys.forEach((k) => map.set(k, rel(path.join(p, f))));
      }
    }
  }
}
const locales = cfg.locales ?? [...localesFound].sort();

// ---------- usages ----------
const sourceDirs = (cfg.sourceDirs ?? ['app', 'Modules', 'resources/views', 'routes']).flatMap(expand);
const files = [...new Set(sourceDirs.flatMap((d) => (fs.statSync(d).isDirectory() ? walk(d) : [d])))];
const used = new Map(); // key -> first location
let dynamicCalls = 0;
const hardcoded = [];
const CALL = /(?:\b__|\btrans|\btrans_choice|@lang|Lang::get|Lang::choice)\(\s*(?:(['"])((?:\\.|(?!\1).)*)\1|([^)'"\s][^),]*))/g;
const UI_METHODS = 'label|placeholder|helperText|hint|heading|subheading|description|title|modalHeading|modalDescription|modalSubmitActionLabel|emptyStateHeading|emptyStateDescription|tooltip|successNotificationTitle|confirmButtonText|navigationLabel|pluralLabel|modelLabel';
const HARD = new RegExp(`->(${UI_METHODS})\\(\\s*(['"])([^'"]*\\p{L}[^'"]*)\\2\\s*[,)]`, 'gu');
const HARD_PROP = /protected\s+static\s+\??string\s+\$(navigationLabel|navigationGroup|modelLabel|pluralModelLabel|title|label)\s*=\s*(['"])([^'"]*\p{L}[^'"]*)\2/gu;
const allow = new Set(cfg.allowHardcoded ?? []);
const derived = (cfg.derived ?? []).map((d) => ({
  re: new RegExp(d.pattern, 'g'),
  keys: d.keys.map((k) => (typeof k === 'string' ? { key: k, unlessMethods: [] } : { unlessMethods: [], ...k })),
}));
const derivedHits = []; // { tpl, value, where }

const ucfirst = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const naivePlural = (s) => {
  if (/[^aeiou]y$/i.test(s)) return s.slice(0, -1) + 'ies';
  if (/(s|x|z|ch|sh)$/i.test(s)) return s + 'es';
  return s + 's';
};
let laravelPlurals = {};
const plural = (s) => laravelPlurals[s] ?? naivePlural(s);
const transform = (tpl, v) =>
  tpl
    .replaceAll('{raw}', v)
    .replaceAll('{ucfirst}', ucfirst(v))
    .replaceAll('{plural}', plural(ucfirst(v)))
    .replaceAll('{plural_raw}', plural(v));

for (const file of files) {
  const src = fs.readFileSync(file, 'utf8');
  const lineOf = (i) => src.slice(0, i).split('\n').length;
  for (const m of src.matchAll(CALL)) {
    // A double-quoted PHP string with $var or {$...} inside is built at runtime: count it as dynamic.
    if (m[2] !== undefined && !(m[1] === '"' && /\$[A-Za-z_{]|\{\$/.test(m[2]))) {
      const key = m[2].replace(/\\(['"])/g, '$1');
      if (key && !used.has(key)) used.set(key, `${rel(file)}:${lineOf(m.index)}`);
    } else dynamicCalls++;
  }
  for (const d of derived)
    for (const m of src.matchAll(d.re))
      for (const k of d.keys) {
        const overridden = k.unlessMethods.length && k.unlessMethods.every((fn) => new RegExp(`function\\s+${fn}\\s*\\(`).test(src));
        if (!overridden) derivedHits.push({ tpl: k.key, value: m[1], where: `${rel(file)}:${lineOf(m.index)} (derived)` });
      }
  if (/Filament|filament/.test(src)) {
    for (const re of [HARD, HARD_PROP])
      for (const m of src.matchAll(re)) {
        const text = m[3];
        if (allow.has(text) || /^[a-z0-9_.:-]+$/.test(text) || /^[A-Z0-9_-]+$/.test(text) || /^(heroicon|fas|far|lucide)[-.:]/.test(text)) continue;
        if (re === HARD_PROP && derived.length && m[1] === 'title') continue; // handled as derived key
        hardcoded.push({ text, where: `${rel(file)}:${lineOf(m.index)}`, method: m[1] });
      }
  }
}

// Laravel's own Str::plural when the project's vendor is installed, so "hero" becomes "heroes" as in the app.
const autoload = path.join(root, 'vendor', 'autoload.php');
const pluralInputs = [...new Set(derivedHits.flatMap((h) => [h.value, ucfirst(h.value)]))];
if (pluralInputs.length && fs.existsSync(autoload)) {
  try {
    const out = execFileSync(
      'php',
      ['-r', '$a = require $argv[1]; $o = []; foreach (json_decode(stream_get_contents(STDIN)) as $s) { $o[$s] = Illuminate\\Support\\Str::plural($s); } echo json_encode($o);', autoload],
      { input: JSON.stringify(pluralInputs), encoding: 'utf8' },
    );
    laravelPlurals = JSON.parse(out);
  } catch {
    // keep the naive English plural
  }
}
for (const h of derivedHits) {
  const key = transform(h.tpl, h.value);
  if (!used.has(key)) used.set(key, h.where);
}

// ---------- checks ----------
const isGroupKey = (k) => {
  const m = k.match(/^((?:[\w-]+::)?[\w-]+)\.[\w.-]+$/);
  return !!m && groupFiles.has(m[1]);
};
// The language a key is written in is its own source: an Arabic key needs a translation in en, not in ar.
const keyLang = (k) => (/[\u0600-\u06FF]/.test(k) ? 'ar' : sourceLocale);
const missing = [];
for (const [key, where] of used) {
  if (/^[\w-]+::/.test(key) && !isGroupKey(key)) continue; // vendor package namespace
  const group = isGroupKey(key);
  const lacking = locales.filter((loc) => {
    if (group) return phpOk && !(groups.get(loc)?.has(key));
    if (loc === keyLang(key)) return false;
    return !(json.get(loc)?.has(key)) && !(groups.get(loc)?.has(key));
  });
  if (lacking.length) missing.push({ key, locales: lacking, where });
}

const duplicates = [];
for (const [loc, map] of json)
  for (const [key, defs] of map)
    if (defs.length > 1) {
      const values = new Set(defs.map((d) => JSON.stringify(d.value)));
      duplicates.push({ locale: loc, key, conflict: values.size > 1, files: defs.map((d) => `${d.file} = ${JSON.stringify(d.value).slice(0, 40)}`) });
    }

// Locale parity per JSON file group (root vs each module): key in one locale's file, not in the other's.
const parity = [];
const byDir = new Map();
for (const [loc, map] of json)
  for (const [key, defs] of map)
    for (const d of defs) {
      const dir = path.dirname(d.file);
      const entry = byDir.get(dir) ?? byDir.set(dir, new Map()).get(dir);
      (entry.get(loc) ?? entry.set(loc, new Set()).get(loc)).add(key);
    }
for (const [dir, perLoc] of byDir) {
  const all = new Set([...perLoc.values()].flatMap((s) => [...s]));
  for (const loc of locales) {
    if (!perLoc.has(loc)) continue;
    for (const key of all) if (loc !== keyLang(key) && !perLoc.get(loc).has(key)) parity.push({ dir, locale: loc, key });
  }
}

const definedJson = new Set([...json.values()].flatMap((m) => [...m.keys()]));
const unused = [...definedJson].filter((k) => !used.has(k));

// ---------- report ----------
const conflicts = duplicates.filter((d) => d.conflict);
const lines = [
  '# i18n-scan',
  '',
  `Locales: ${locales.join(', ')} (source ${sourceLocale}). Files scanned: ${files.length}. Keys used: ${used.size}, dynamic calls not checkable: ${dynamicCalls}.${phpOk ? '' : ' PHP not available: group (file.key) translations skipped.'}`,
  '',
  `| Check | Count | Blocking |`,
  `|---|---|---|`,
  `| Missing keys | ${missing.length} | yes |`,
  `| Same key, different values in two files | ${conflicts.length} | yes |`,
  `| Hard-coded UI text in Filament code | ${hardcoded.length} | yes |`,
  `| Same key defined twice, same value | ${duplicates.length - conflicts.length} | no |`,
  `| Locale files out of sync | ${parity.length} | no |`,
  `| Defined but unused (JSON) | ${unused.length} | no |`,
  '',
];
const list = (title, items, fmt) => {
  if (!items.length) return;
  lines.push(`## ${title} (${items.length})`);
  items.slice(0, maxItems).forEach((x) => lines.push(`- ${fmt(x)}`));
  if (items.length > maxItems) lines.push(`- … ${items.length - maxItems} more in i18n-scan.json`);
  lines.push('');
};
list('Missing keys', missing, (m) => `"${m.key}" missing in ${m.locales.join(', ')} (used at ${m.where})`);
list('Conflicting duplicates (one silently wins)', conflicts, (d) => `[${d.locale}] "${d.key}": ${d.files.join(' | ')}`);
list('Hard-coded UI text (wrap in __() and add keys)', hardcoded, (h) => `${h.method}: "${h.text}" at ${h.where}`);
list('Duplicates with the same value (remove one)', duplicates.filter((d) => !d.conflict), (d) => `[${d.locale}] "${d.key}" in ${d.files.map((f) => f.split(' = ')[0]).join(', ')}`);
list('Locale files out of sync', parity, (p) => `${p.dir}: "${p.key}" missing in ${p.locale}.json`);

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'i18n-scan.json'), JSON.stringify({ locales, missing, duplicates, hardcoded, parity, unused }, null, 2));
fs.writeFileSync(path.join(outDir, 'i18n-scan.md'), lines.join('\n'));
console.log(lines.slice(0, 13).join('\n'));
console.log(`Full report: ${rel(path.join(outDir, 'i18n-scan.md'))}`);
process.exit(missing.length || conflicts.length || hardcoded.length ? 1 : 0);
