#!/usr/bin/env node
/**
 * tools/build.mjs — inline everything into a single self-contained
 * dist/index.html. SPEC §0: no build step is required to *run* the game; this
 * exists only so the whole thing can be handed over as one file.
 *
 * What it does:
 *   1. resolves the ES module graph from js/main.js, following BOTH static
 *      imports and the dynamic `await import()` calls main.js uses to degrade
 *      when a module is missing,
 *   2. rewrites each module's import/export syntax into a tiny synchronous
 *      registry (a lazy factory per module, memoised — no bundler, no deps),
 *   3. inlines css/style.css into a <style>,
 *   4. writes dist/index.html and then AUDITS it: any surviving reference to
 *      anything outside the file is a build failure.
 *
 * The output is a classic <script> rather than a module: there is no import
 * syntax left in it, and a classic script is the one form that also runs from
 * a file:// URL with no server at all.
 *
 * Usage:  node tools/build.mjs [--out dist/index.html] [--quiet]
 */

import { readFileSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
import { dirname, resolve, relative, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const argv = process.argv.slice(2);
const QUIET = argv.includes('--quiet');
const outArg = argv.indexOf('--out');
const OUT = resolve(ROOT, outArg >= 0 && argv[outArg + 1] ? argv[outArg + 1] : 'dist/index.html');

const ENTRY = 'js/main.js';
const say = (...a) => { if (!QUIET) console.log(...a); };

// ---------------------------------------------------------------------------
// module graph
// ---------------------------------------------------------------------------

/** A project-root-relative, posix-separated key: 'js/state.js'. */
const keyOf = (abs) => relative(ROOT, abs).split('\\').join('/');
const readModule = (key) => readFileSync(resolve(ROOT, key), 'utf8');

/** Every specifier this source imports, static or dynamic. */
function specifiersIn(src) {
  const out = [];
  const push = (s) => { if (s && !out.includes(s)) out.push(s); };
  // static:  import ... from 'x'   |   import 'x'
  for (const m of src.matchAll(/(?:^|[\s;}])import\s+(?:[^'"();]*?\sfrom\s*)?['"]([^'"]+)['"]/g)) push(m[1]);
  // dynamic: import('x')
  for (const m of src.matchAll(/\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g)) push(m[1]);
  return out;
}

function resolveSpec(fromKey, spec) {
  if (!spec.startsWith('.')) throw new Error(`${fromKey}: bare specifier "${spec}" — SPEC §0 forbids dependencies`);
  return posix.normalize(posix.join(posix.dirname(fromKey), spec));
}

// ---------------------------------------------------------------------------
// the transform: ES module syntax -> registry calls
//
// Deliberately narrow. It handles exactly the forms this project uses and
// throws on anything it does not recognise, rather than silently emitting
// something that half-works. The generated bundle is then syntax-checked.
// ---------------------------------------------------------------------------

function transform(key, src) {
  const exported = new Set();
  let out = src;

  // --- imports -------------------------------------------------------------
  // import defaultName, { a, b as c } from './x.js'
  // import * as NS from './x.js'
  // import './x.js'
  out = out.replace(
    /(^|\n)([ \t]*)import\s+([^'";]+?)\s+from\s*['"]([^'"]+)['"]\s*;?/g,
    (whole, nl, indent, clause, spec) => {
      const target = JSON.stringify(resolveSpec(key, spec));
      const parts = [];
      let rest = clause.trim();

      const ns = rest.match(/^\*\s+as\s+([A-Za-z_$][\w$]*)$/);
      if (ns) return `${nl}${indent}const ${ns[1]} = __mod(${target});`;

      // a leading default binding, optionally followed by a named clause
      const lead = rest.match(/^([A-Za-z_$][\w$]*)\s*(?:,\s*)?/);
      if (lead && !rest.startsWith('{')) {
        parts.push(`const ${lead[1]} = __mod(${target}).default;`);
        rest = rest.slice(lead[0].length).trim();
      }
      if (rest.startsWith('{')) {
        const inner = rest.replace(/^\{|\}$/g, '').trim();
        const binds = inner ? inner.split(',').map((s) => {
          const [a, b] = s.split(/\s+as\s+/).map((x) => x.trim());
          return b ? `${a}: ${b}` : a;
        }).filter(Boolean).join(', ') : '';
        parts.push(binds ? `const { ${binds} } = __mod(${target});` : `__mod(${target});`);
        rest = '';
      } else if (rest.startsWith('*')) {
        const m = rest.match(/^\*\s+as\s+([A-Za-z_$][\w$]*)$/);
        if (!m) throw new Error(`${key}: cannot read import clause "${clause}"`);
        parts.push(`const ${m[1]} = __mod(${target});`);
        rest = '';
      }
      if (rest) throw new Error(`${key}: cannot read import clause "${clause}"`);
      return `${nl}${indent}${parts.join(' ')}`;
    }
  );

  // bare side-effect import
  out = out.replace(/(^|\n)([ \t]*)import\s*['"]([^'"]+)['"]\s*;?/g,
    (w, nl, indent, spec) => `${nl}${indent}__mod(${JSON.stringify(resolveSpec(key, spec))});`);

  // --- dynamic import ------------------------------------------------------
  // A promise, so main.js's try/catch degradation path behaves identically.
  out = out.replace(/\bimport\s*\(\s*(['"])([^'"]+)\1\s*\)/g,
    (w, q, spec) => `__modAsync(${JSON.stringify(resolveSpec(key, spec))})`);

  // --- exports -------------------------------------------------------------
  out = out.replace(/(^|\n)([ \t]*)export\s+default\s+/g, (w, nl, indent) => {
    exported.add('default');
    return `${nl}${indent}__exports.default = `;
  });

  out = out.replace(/(^|\n)([ \t]*)export\s+(async\s+)?function\s*(\*?)\s*([A-Za-z_$][\w$]*)/g,
    (w, nl, indent, asy, star, name) => { exported.add(name); return `${nl}${indent}${asy || ''}function${star} ${name}`; });

  out = out.replace(/(^|\n)([ \t]*)export\s+class\s+([A-Za-z_$][\w$]*)/g,
    (w, nl, indent, name) => { exported.add(name); return `${nl}${indent}class ${name}`; });

  out = out.replace(/(^|\n)([ \t]*)export\s+(const|let|var)\s+([A-Za-z_$][\w$]*)/g,
    (w, nl, indent, kind, name) => { exported.add(name); return `${nl}${indent}${kind} ${name}`; });

  // export { a, b as c };
  out = out.replace(/(^|\n)([ \t]*)export\s*\{([^}]*)\}\s*;?/g, (w, nl, indent, inner) => {
    const lines = inner.split(',').map((s) => s.trim()).filter(Boolean).map((s) => {
      const [a, b] = s.split(/\s+as\s+/).map((x) => x.trim());
      exported.add(b || a);
      return `__exports[${JSON.stringify(b || a)}] = ${a};`;
    });
    return `${nl}${indent}${lines.join(' ')}`;
  });

  if (/(^|\n)[ \t]*export[\s{*]/.test(out)) {
    const line = out.split('\n').find((l) => /^[ \t]*export[\s{*]/.test(l));
    throw new Error(`${key}: an export form this bundler does not understand:\n    ${line}`);
  }
  if (/(^|\n)[ \t]*import[\s{*(]/.test(out)) {
    const line = out.split('\n').find((l) => /^[ \t]*import[\s{*(]/.test(l));
    throw new Error(`${key}: an import form this bundler does not understand:\n    ${line}`);
  }
  if (out.includes('import.meta')) {
    throw new Error(`${key}: uses import.meta, which cannot survive inlining`);
  }

  // Assign at the END of the body: function declarations hoist, const/let do
  // not, and this is the one position that is correct for both.
  const tail = [...exported].filter((n) => n !== 'default')
    .map((n) => `  __exports[${JSON.stringify(n)}] = ${n};`).join('\n');

  return { code: out, tail, exported };
}

// ---------------------------------------------------------------------------
// collect
// ---------------------------------------------------------------------------

const modules = new Map();   // key -> { code, tail }
function collect(key) {
  if (modules.has(key)) return;
  let src;
  try { src = readModule(key); }
  catch { throw new Error(`missing module: ${key}`); }
  modules.set(key, null);                      // reserve, so cycles terminate
  const specs = specifiersIn(src);
  const t = transform(key, src);
  modules.set(key, t);
  for (const s of specs) collect(resolveSpec(key, s));
}

collect(ENTRY);

// ---------------------------------------------------------------------------
// emit
// ---------------------------------------------------------------------------

const RUNTIME = `
/* --------------------------------------------------------------------------
   red-under-green — single-file build (tools/build.mjs).
   The ES module graph, flattened into one lazy registry. No imports remain,
   so this runs as a classic script, including straight off a file:// URL.
   -------------------------------------------------------------------------- */
(function () {
'use strict';
var __factories = Object.create(null);
var __cache = Object.create(null);
function __mod(id) {
  if (__cache[id]) return __cache[id].exports;
  var f = __factories[id];
  if (!f) throw new Error('module not found: ' + id);
  var rec = __cache[id] = { exports: Object.create(null) };
  f(rec.exports);
  return rec.exports;
}
function __modAsync(id) {
  // Mirrors dynamic import(): always a promise, and it rejects the same way.
  return new Promise(function (res) { res(__mod(id)); });
}
`;

const parts = [RUNTIME];
for (const [key, m] of modules) {
  parts.push(`\n/* ==== ${key} ${'='.repeat(Math.max(0, 62 - key.length))} */`);
  parts.push(`__factories[${JSON.stringify(key)}] = function (__exports) {`);
  parts.push(m.code.replace(/^/gm, '  ').replace(/\s+$/, ''));
  if (m.tail) parts.push(m.tail);
  parts.push('};');
}
parts.push(`\n__mod(${JSON.stringify(ENTRY)});\n})();`);
const bundleJs = parts.join('\n');

// syntax-check the bundle before it is wrapped in HTML
const probe = resolve(tmpdir(), `rug-bundle-${process.pid}.js`);
writeFileSync(probe, bundleJs, 'utf8');
try {
  execFileSync(process.execPath, ['--check', probe], { stdio: 'pipe' });
} catch (err) {
  console.error('The generated bundle does not parse:\n');
  console.error(String(err.stderr || err.stdout || err.message));
  console.error(`\n(the offending bundle is at ${probe})`);
  process.exit(1);
}

const css = readFileSync(resolve(ROOT, 'css/style.css'), 'utf8');
let html = readFileSync(resolve(ROOT, 'index.html'), 'utf8');

html = html.replace(/[ \t]*<link\s+rel="stylesheet"[^>]*>\s*\n?/i,
  `<style>\n${css.replace(/\s+$/, '')}\n</style>\n`);

html = html.replace(/[ \t]*<script\s+type="module"[^>]*><\/script>\s*\n?/i,
  // </script> can only appear inside the bundle as prose or a string; split it
  // so the parser cannot end the block early.
  `<script>\n${bundleJs.replace(/<\/script>/gi, '<\\/script>')}\n</script>\n`);

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, html, 'utf8');

// ---------------------------------------------------------------------------
// audit: nothing may point outside this file
// ---------------------------------------------------------------------------

const faults = [];
const body = readFileSync(OUT, 'utf8');

if (/<link\b[^>]*\brel=["']?stylesheet/i.test(body)) faults.push('a <link rel=stylesheet> survived');
if (/<script\b[^>]*\bsrc=/i.test(body)) faults.push('a <script src> survived');
if (/\btype=["']module["']/i.test(body)) faults.push('a module script survived — imports would fail');
for (const m of body.matchAll(/\b(?:src|href)\s*=\s*["']([^"']*)["']/gi)) {
  const v = m[1].trim();
  if (!v || v.startsWith('#') || v.startsWith('data:') || v.startsWith('?')) continue;
  faults.push(`external reference: ${v}`);
}
// Only the stylesheet: `new URL(...)` in the script is not a css url().
const styleBlocks = [...body.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]);
for (const block of styleBlocks) {
  for (const m of block.matchAll(/url\(\s*['"]?([^'")]+)/g)) {
    const v = m[1].trim();
    if (v.startsWith('data:') || v.startsWith('#')) continue;
    faults.push(`external css url(): ${v}`);
  }
  if (/@import\b/.test(block)) faults.push('a css @import survived');
}
if (!styleBlocks.length) faults.push('the stylesheet was not inlined');
if (/(^|\n)\s*import\s/.test(bundleJs)) faults.push('import syntax survived in the bundle');
for (const k of modules.keys()) {
  if (!body.includes(`__factories["${k}"]`)) faults.push(`module ${k} is not in the output`);
}

const kb = (n) => (n / 1024).toFixed(1) + ' kB';
say(`red-under-green — single-file build`);
say('  modules  ' + [...modules.keys()].join(' · '));
say(`  css      ${kb(css.length)}`);
say(`  script   ${kb(bundleJs.length)}`);
say(`  out      ${keyOf(OUT)}  ${kb(statSync(OUT).size)}`);

if (faults.length) {
  console.error('\nEXTERNAL REFERENCES REMAIN — the build is not self-contained:');
  for (const f of faults) console.error('  ✗ ' + f);
  process.exit(1);
}
say('  self-contained: no external references, no imports, one file.');
