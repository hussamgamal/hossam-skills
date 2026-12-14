#!/usr/bin/env node
// ui-verify: measure an implementation against a reference instead of eyeballing screenshots.
// Usage: node verify.mjs [--config ui-verify.config.json] [--page name] [--viewport name] [--theme name]
//                        [--save-baseline] [--baseline] [--no-a11y] [--max-items 15]
// Exit code: 0 pass, 1 blocking differences, 2 config or runtime error.

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';
import axeModule from '@axe-core/playwright';

const AxeBuilder = axeModule.default ?? axeModule;

// ---------- CLI and config ----------
const argv = process.argv.slice(2);
const flag = (name) => argv.includes(`--${name}`);
const opt = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : fallback;
};

const configPath = path.resolve(opt('config', 'ui-verify.config.json'));
if (!fs.existsSync(configPath)) fail(`Config not found: ${configPath}`);
const cfg = JSON.parse(fs.readFileSync(configPath, 'utf8'));
const baseDir = path.dirname(configPath);
const outDir = path.resolve(baseDir, cfg.out ?? '.ui-verify');
const maxItems = Number(opt('max-items', cfg.maxItems ?? 15));
const tol = { px: 1, deltaE: 2, sizeRatio: 0.02, ...(cfg.tolerance ?? {}) };
const viewports = cfg.viewports ?? [
  { name: 'mobile', width: 390, height: 844 },
  { name: 'desktop', width: 1440, height: 900 },
];
const themes = cfg.themes ?? ['light', 'dark'];
const locales = cfg.locales ?? [null];
const tokens = cfg.tokens ? JSON.parse(fs.readFileSync(path.resolve(baseDir, cfg.tokens), 'utf8')) : null;
const useBaseline = flag('baseline');
const saveBaseline = flag('save-baseline');
const runA11y = !flag('no-a11y') && cfg.a11y !== false;

function fail(message) {
  console.error(`ui-verify: ${message}`);
  process.exit(2);
}

// ---------- helpers ----------
const fill = (s, job) =>
  String(s).replaceAll('{locale}', job.locale ?? '').replaceAll('{viewport}', job.viewport.name).replaceAll('{theme}', job.theme);

function resolveUrl(url, job) {
  const u = fill(url, job);
  if (/^(https?|file|data):\/\//.test(u) || u.startsWith('data:')) return u;
  const rel = u.startsWith('file:') ? u.slice(5) : u;
  const [file, hash = ''] = rel.split('#');
  return pathToFileURL(path.resolve(baseDir, file)).href + (hash ? `#${hash}` : '');
}

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const v = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.slice(0, 6);
  return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16));
}
const toHex = (rgb) => '#' + rgb.slice(0, 3).map((c) => Math.round(c).toString(16).padStart(2, '0')).join('');

function rgbToLab([r, g, b]) {
  const lin = (c) => {
    c /= 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  const y = R * 0.2126 + G * 0.7152 + B * 0.0722;
  const z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}
function deltaE(a, b) {
  const [l1, a1, b1] = rgbToLab(a);
  const [l2, a2, b2] = rgbToLab(b);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}
const px = (v) => (typeof v === 'string' && v.endsWith('px') ? parseFloat(v) : NaN);

async function pool(items, size, worker) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        results[i] = await worker(items[i], i);
      }
    }),
  );
  return results;
}

// ---------- browser side ----------
async function prepare(page, target, job) {
  await page.emulateMedia({ colorScheme: job.theme === 'dark' ? 'dark' : 'light', reducedMotion: 'reduce' });
  await page.goto(resolveUrl(target.url, job), { waitUntil: 'load', timeout: 60000 });
  await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
  await runSteps(page, target.setup, job);
  await runSteps(page, target.themeSetup?.[job.theme], job);
  await page.addStyleTag({
    content: '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important;scroll-behavior:auto!important}',
  });
  await page.evaluate(async () => {
    // Trigger lazy content and scroll-reveal, then return to the top.
    const step = Math.max(200, innerHeight * 0.8);
    for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
      scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 40));
    }
    scrollTo(0, 0);
    await document.fonts.ready;
  });
  if (target.wait) await page.waitForSelector(target.wait, { timeout: 15000 });
  await page.waitForTimeout(cfg.settleMs ?? 300);
}

async function runSteps(page, steps = [], job) {
  for (const s of steps ?? []) {
    if (s.click) await page.click(s.click);
    else if (s.fill) await page.fill(s.fill[0], fill(s.fill[1], job));
    else if (s.press) await page.keyboard.press(s.press);
    else if (s.hover) await page.hover(s.hover);
    else if (s.goto) await page.goto(resolveUrl(s.goto, job), { waitUntil: 'load' });
    else if (s.eval) await page.evaluate(s.eval);
    else if (s.localStorage) {
      await page.evaluate((kv) => Object.entries(kv).forEach(([k, v]) => localStorage.setItem(k, v)), s.localStorage);
      await page.reload({ waitUntil: 'load' });
    } else if (s.reload) await page.reload({ waitUntil: 'load' });
    else if (typeof s.wait === 'number') await page.waitForTimeout(s.wait);
    else if (s.wait) await page.waitForSelector(s.wait, { timeout: 15000 });
  }
}

// Runs inside the page. Collects texts, mapped elements, icons, headings, layout problems and token samples.
function collect({ map, ignore, wantTokens }) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const cache = new Map();
  const rgba = (c) => {
    if (!c || c === 'transparent') return [0, 0, 0, 0];
    if (cache.has(c)) return cache.get(c);
    // Read alpha from the string and draw the colour opaque, so the RGB stays exact.
    const pct = (v) => (v.endsWith('%') ? parseFloat(v) / 100 : parseFloat(v));
    let a = 1;
    let opaque = c;
    const slash = c.match(/\/\s*([\d.]+%?)\s*\)$/);
    const legacy = c.match(/^rgba?\(\s*([^,()]+),\s*([^,()]+),\s*([^,()]+)(?:,\s*([^,()]+))?\)$/);
    if (slash) {
      a = pct(slash[1]);
      opaque = c.replace(/\/\s*[\d.]+%?\s*\)$/, ')');
    } else if (legacy) {
      if (legacy[4] !== undefined) a = pct(legacy[4].trim());
      opaque = `rgb(${legacy[1]}, ${legacy[2]}, ${legacy[3]})`;
    }
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = '#000';
    ctx.fillStyle = opaque;
    ctx.fillRect(0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data;
    const out = [d[0], d[1], d[2], Math.round(a * 1000) / 1000];
    cache.set(c, out);
    return out;
  };
  const hex = (c) => {
    const [r, g, b, a] = rgba(c);
    if (a === 0) return null;
    const h = '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
    return a < 1 ? `${h}/${a}` : h;
  };
  const colorsIn = (str) =>
    !str || str === 'none' ? str : str.replace(/(rgba?|hsla?|oklch|oklab|lab|lch|color)\([^()]*\)|#[0-9a-f]{3,8}\b/gi, (m) => hex(m) ?? 'transparent');
  const norm = (t) => t.replace(/\s+/g, ' ').trim();
  const ignored = (el) => ignore.some((sel) => el.closest(sel));
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    const s = getComputedStyle(el);
    if (s.visibility === 'hidden' || s.display === 'none' || Number(s.opacity) === 0) return false;
    // The browser's own answer covers closed <details>, content-visibility and hidden ancestors.
    if (el.checkVisibility && !el.checkVisibility({ contentVisibilityAuto: true, opacityProperty: true, visibilityProperty: true })) return false;
    const closed = el.closest('details:not([open])');
    if (closed && !el.closest('summary')) return false;
    return !el.closest('[aria-hidden="true"],[inert],dialog:not([open])');
  };
  const selector = (el) => {
    const ui = el.closest('[data-ui]');
    const parts = [];
    for (let n = el; n && n !== document.body && parts.length < 4; n = n.parentElement) {
      if (n.dataset?.ui) {
        parts.unshift(`[data-ui="${n.dataset.ui}"]`);
        break;
      }
      let p = n.tagName.toLowerCase();
      if (n.id) {
        parts.unshift(`${p}#${n.id}`);
        break;
      }
      const cls = [...n.classList].filter((c) => !/[:[\]/]/.test(c)).slice(0, 2);
      if (cls.length) p += '.' + cls.join('.');
      parts.unshift(p);
    }
    return { sel: parts.join(' > '), ui: ui?.dataset.ui ?? null };
  };
  const box = (el) => {
    const r = el.getBoundingClientRect();
    return { x: Math.round(r.x), y: Math.round(r.y + scrollY), w: Math.round(r.width), h: Math.round(r.height) };
  };
  const hasSurface = (s) =>
    rgba(s.backgroundColor)[3] > 0 || s.backgroundImage !== 'none' || parseFloat(s.borderTopWidth) > 0 || s.boxShadow !== 'none';
  const surfaceStyle = (el) => {
    const s = getComputedStyle(el);
    return {
      background: hex(s.backgroundColor),
      backgroundImage: s.backgroundImage === 'none' ? null : colorsIn(s.backgroundImage).slice(0, 160),
      radius: s.borderRadius,
      padding: s.padding,
      border: parseFloat(s.borderTopWidth) > 0 ? `${s.borderTopWidth} ${s.borderTopStyle} ${hex(s.borderTopColor)}` : null,
      shadow: s.boxShadow === 'none' ? null : colorsIn(s.boxShadow),
      gap: s.display.includes('flex') || s.display.includes('grid') ? s.gap : null,
    };
  };
  const textStyle = (el) => {
    const s = getComputedStyle(el);
    const align = s.textAlign === 'start' ? (s.direction === 'rtl' ? 'right' : 'left') : s.textAlign === 'end' ? (s.direction === 'rtl' ? 'left' : 'right') : s.textAlign;
    return {
      color: hex(s.color),
      fontSize: s.fontSize,
      fontWeight: s.fontWeight,
      fontFamily: s.fontFamily.split(',')[0].replace(/["']/g, '').trim(),
      lineHeight: s.lineHeight,
      letterSpacing: s.letterSpacing,
      textAlign: align,
    };
  };
  const surfaceOf = (el) => {
    for (let n = el, i = 0; n && n !== document.body && i < 4; n = n.parentElement, i++) {
      if (hasSurface(getComputedStyle(n))) return n;
    }
    return null;
  };

  const all = [...document.body.querySelectorAll('*')].filter((el) => !ignored(el) && visible(el));

  // Texts: elements with their own text.
  const texts = [];
  for (const el of all) {
    if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE'].includes(el.tagName)) continue;
    const own = norm([...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' '));
    if (!own || own.length > 300) continue;
    const surf = surfaceOf(el);
    texts.push({
      t: own,
      tag: el.tagName.toLowerCase(),
      ...selector(el),
      box: box(el),
      st: textStyle(el),
      surface: surf ? { ...surfaceStyle(surf), w: box(surf).w, h: box(surf).h } : null,
    });
  }

  // Mapped elements: data-ui in the page, plus the reference map (name -> selector).
  const uis = {};
  const addUi = (name, el) => {
    if (!el || uis[name] || !visible(el)) return;
    const b = box(el);
    uis[name] = { ...selector(el), box: b, st: { ...textStyle(el), ...surfaceStyle(el), w: b.w, h: b.h } };
  };
  document.querySelectorAll('[data-ui]').forEach((el) => addUi(el.dataset.ui, el));
  Object.entries(map ?? {}).forEach(([name, sel]) => addUi(name, document.querySelector(sel)));

  // Icons: inline SVG geometry, icon fonts, small images.
  const hash = (s) => {
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  };
  const labelOf = (el) => norm((el.closest('a,button,li,label,[role],[data-ui]') ?? el.parentElement)?.textContent ?? '').slice(0, 40);
  const icons = [];
  for (const el of all) {
    let sig = null;
    if (el.tagName === 'svg' && !el.parentElement.closest('svg')) {
      sig = [...el.querySelectorAll('path,circle,rect,line,polyline,polygon,ellipse,use')]
        .map((n) => n.tagName + (n.getAttribute('d') ?? n.getAttribute('points') ?? n.getAttribute('href') ?? ['cx', 'cy', 'r', 'x', 'y', 'width', 'height', 'x1', 'y1', 'x2', 'y2', 'rx', 'ry'].map((a) => n.getAttribute(a) ?? '').join(',')))
        .join('|')
        .replace(/\s+/g, ' ')
        .replace(/(\d+\.\d{2})\d+/g, '$1');
      if (!sig) continue;
    } else if (el.tagName === 'I' || /\b(material-symbols|material-icons|fa-|ti-|bi-|ri-|icon-)/.test(el.className?.baseVal ?? el.className ?? '')) {
      const cls = [...el.classList].filter((c) => /^(fa|ti|bi|ri|icon|material|lucide|ph)/.test(c)).sort().join('.');
      sig = cls || el.textContent.trim() ? `font:${cls}:${el.textContent.trim()}` : null;
    } else if (el.tagName === 'IMG' && el.getBoundingClientRect().width <= 64) {
      sig = 'img:' + (el.getAttribute('src') ?? '').split('/').pop().split('?')[0].slice(0, 80);
    }
    if (sig) icons.push({ h: hash(sig), label: labelOf(el), ...selector(el), box: box(el) });
  }

  // Headings: semantic headings plus large bold text, in reading order.
  const headings = texts
    .filter((t) => /^h[1-4]$/.test(t.tag) || (parseFloat(t.st.fontSize) >= 20 && Number(t.st.fontWeight) >= 600))
    .map((t) => ({ t: t.t, y: t.box.y, x: t.box.x, size: t.st.fontSize }));

  // Layout problems.
  const vw = document.documentElement.clientWidth;
  const clippedByAncestor = (el) => {
    for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
      const o = getComputedStyle(n).overflowX;
      if (o !== 'visible') return true;
    }
    return false;
  };
  const offscreen = [];
  for (const el of all) {
    const r = el.getBoundingClientRect();
    if ((r.right > vw + 1 || r.left < -1) && !clippedByAncestor(el) && getComputedStyle(el).position !== 'fixed') {
      if (!offscreen.some((o) => o.el.contains(el))) offscreen.push({ el, ...selector(el), box: box(el) });
    }
  }
  const clipped = [];
  for (const el of all) {
    const s = getComputedStyle(el);
    if (!['hidden', 'clip'].includes(s.overflowX) || s.textOverflow === 'ellipsis' || s.webkitLineClamp !== 'none') continue;
    if (el.scrollWidth > el.clientWidth + 1 && norm(el.textContent)) clipped.push({ ...selector(el), text: norm(el.textContent).slice(0, 40) });
  }
  const smallTargets = [];
  if (vw < 768) {
    for (const el of all) {
      if (!el.matches('a,button,[role="button"],input[type="checkbox"],input[type="radio"],select')) continue;
      const r = el.getBoundingClientRect();
      const inline = getComputedStyle(el).display === 'inline' && el.parentElement && norm(el.parentElement.textContent) !== norm(el.textContent);
      if (!inline && (r.width < 44 || r.height < 44)) smallTargets.push({ ...selector(el), size: `${Math.round(r.width)}x${Math.round(r.height)}` });
    }
  }

  // Surfaces without text: candidates for data-ui.
  const textless = all
    .filter((el) => hasSurface(getComputedStyle(el)) && !norm(el.textContent) && !el.closest('[data-ui]'))
    .map((el) => ({ ...selector(el), box: box(el) }))
    .filter((s) => s.box.w * s.box.h >= 1600)
    .sort((a, b) => b.box.w * b.box.h - a.box.w * a.box.h)
    .slice(0, 8);

  // Token samples for design-system lint.
  const samples = [];
  if (wantTokens) {
    for (const el of all) {
      const s = getComputedStyle(el);
      const { sel } = selector(el);
      const push = (prop, value) => value && samples.push({ prop, value, sel });
      const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      if (hasText) {
        push('color', hex(s.color));
        push('fontSize', s.fontSize);
        push('fontFamily', s.fontFamily.split(',')[0].replace(/["']/g, '').trim());
      }
      push('background', hex(s.backgroundColor));
      if (parseFloat(s.borderTopWidth) > 0) push('borderColor', hex(s.borderTopColor));
      for (const p of ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'marginTop', 'marginRight', 'marginBottom', 'marginLeft', 'rowGap', 'columnGap']) {
        const v = s[p];
        if (v && v !== '0px' && v !== 'normal' && v !== 'auto') push('spacing', v);
      }
      if (s.borderTopLeftRadius !== '0px') push('radius', s.borderTopLeftRadius);
    }
  }

  return {
    width: vw,
    height: document.documentElement.scrollHeight,
    dir: getComputedStyle(document.documentElement).direction,
    overflowX: document.documentElement.scrollWidth > vw + 1,
    texts,
    uis,
    icons,
    headings,
    offscreen: offscreen.slice(0, 10).map(({ el, ...o }) => o),
    clipped: clipped.slice(0, 10),
    smallTargets: smallTargets.slice(0, 10),
    textless,
    samples,
  };
}

async function capture(browser, target, job, side) {
  const context = await browser.newContext({
    viewport: { width: job.viewport.width, height: job.viewport.height },
    deviceScaleFactor: 1,
    locale: job.locale ?? undefined,
    colorScheme: job.theme === 'dark' ? 'dark' : 'light',
    reducedMotion: 'reduce',
    storageState: target.storageState ? path.resolve(baseDir, target.storageState) : undefined,
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 200)));
  try {
    await prepare(page, target, job);
    const data = await page.evaluate(collect, {
      map: side === 'reference' ? target.map ?? {} : {},
      ignore: [...(cfg.ignore ?? []), ...(target.ignore ?? [])],
      wantTokens: side === 'actual' && !!tokens,
    });
    const shot = path.join(outDir, 'shots', `${job.id}.${side}.png`);
    await page.screenshot({
      path: shot,
      fullPage: true,
      animations: 'disabled',
      caret: 'hide',
      mask: [...(cfg.mask ?? []), ...(target.mask ?? [])].map((s) => page.locator(s)),
      maskColor: '#ff00ff',
    });
    let a11y = null;
    if (side === 'actual' && runA11y) {
      const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
      a11y = res.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, count: v.nodes.length, target: String(v.nodes[0]?.target ?? '') }));
    }
    return { data, shot, a11y, errors };
  } finally {
    await context.close();
  }
}

// ---------- comparisons ----------
const loose = (t) =>
  t
    .toLowerCase()
    .replace(/[ً-ْٰـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[\s\p{P}\p{S}]+/gu, '');
const isDynamic = (t) => /^[\d\s.,:/%+\-()٠-٩]*(ر\.?س|sar|egp|\$|ج\.?م)?[\d\s.,:/%+\-()٠-٩]*$/i.test(t);

function pairTexts(ref, act) {
  const byKey = (list, keyFn) => {
    const m = new Map();
    list.forEach((x) => (m.get(keyFn(x)) ?? m.set(keyFn(x), []).get(keyFn(x))).push(x));
    return m;
  };
  const order = (a, b) => a.box.y - b.box.y || a.box.x - b.box.x;
  const pairs = [];
  const copy = [];
  let restRef = [];
  const usedAct = new Set();
  const actByText = byKey([...act].sort(order), (x) => x.t);
  for (const [key, refs] of byKey([...ref].sort(order), (x) => x.t)) {
    const acts = actByText.get(key) ?? [];
    refs.forEach((r, i) => {
      if (acts[i]) {
        pairs.push([r, acts[i]]);
        usedAct.add(acts[i]);
      } else restRef.push(r);
    });
  }
  const restActLoose = byKey(act.filter((a) => !usedAct.has(a)).sort(order), (x) => loose(x.t));
  const missing = [];
  for (const r of restRef) {
    const cand = restActLoose.get(loose(r.t))?.shift();
    if (cand && loose(r.t)) {
      pairs.push([r, cand]);
      usedAct.add(cand);
      copy.push({ ref: r.t, actual: cand.t });
    } else if (!isDynamic(r.t)) missing.push(r);
  }
  const extra = act.filter((a) => !usedAct.has(a) && !isDynamic(a.t));
  return { pairs, copy, missing, extra };
}

function compareStyle(a, b) {
  const diffs = [];
  for (const prop of new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])) {
    const va = a?.[prop] ?? null;
    const vb = b?.[prop] ?? null;
    if (va === vb) continue;
    if (['color', 'background'].includes(prop)) {
      if (va && vb) {
        const [ha, aa = '1'] = va.split('/');
        const [hb, ab = '1'] = vb.split('/');
        if (deltaE(hexToRgb(ha), hexToRgb(hb)) <= tol.deltaE && Math.abs(Number(aa) - Number(ab)) <= 0.05) continue;
      }
      diffs.push({ prop, kind: 'color', ref: va, actual: vb });
    } else if (['fontSize', 'letterSpacing', 'lineHeight'].includes(prop)) {
      if (Math.abs(px(va) - px(vb)) <= tol.px) continue;
      diffs.push({ prop, kind: 'font', ref: va, actual: vb });
    } else if (prop === 'fontWeight') {
      if (Math.abs(Number(va) - Number(vb)) < 100) continue;
      diffs.push({ prop, kind: 'font', ref: va, actual: vb });
    } else if (prop === 'fontFamily') {
      if (String(va).toLowerCase() === String(vb).toLowerCase()) continue;
      diffs.push({ prop, kind: 'font', ref: va, actual: vb });
    } else if (['padding', 'radius', 'gap'].includes(prop)) {
      const na = String(va ?? '0px').split(' ').map(px);
      const nb = String(vb ?? '0px').split(' ').map(px);
      const len = Math.max(na.length, nb.length);
      const get = (arr, i) => (Number.isNaN(arr[i] ?? arr[0]) ? 0 : (arr[i] ?? arr[i % 2] ?? arr[0]));
      if ([...Array(len)].every((_, i) => Math.abs(get(na, i) - get(nb, i)) <= tol.px)) continue;
      diffs.push({ prop, kind: 'spacing', ref: va, actual: vb });
    } else if (['w', 'h'].includes(prop)) {
      if (Math.abs(va - vb) <= Math.max(2, tol.sizeRatio * Math.max(va, vb))) continue;
      diffs.push({ prop, kind: 'size', ref: va, actual: vb });
    } else if (prop === 'textAlign') {
      diffs.push({ prop, kind: 'font', ref: va, actual: vb });
    } else {
      diffs.push({ prop, kind: prop === 'border' || prop === 'shadow' || prop === 'backgroundImage' ? 'color' : 'other', ref: va, actual: vb });
    }
  }
  return diffs;
}

function groupDiffs(list) {
  // Same change on many elements = one systematic issue.
  const groups = new Map();
  for (const d of list) {
    const key = `${d.prop}|${d.ref}|${d.actual}`;
    const g = groups.get(key) ?? { ...d, count: 0, examples: [] };
    g.count++;
    if (g.examples.length < 3) g.examples.push(d.where);
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => b.count - a.count);
}

function lcs(a, b) {
  const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const keep = new Set();
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (a[i] === b[j]) {
      keep.add(a[i]);
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
    else j++;
  }
  return keep;
}

function compareStructure(ref, act) {
  const keys = (list) => list.filter((h) => !isDynamic(h.t)).map((h) => loose(h.t)).filter(Boolean);
  const a = keys(ref.headings);
  const b = keys(act.headings);
  const inOrder = lcs(a, b);
  const label = (list, key) => list.find((h) => loose(h.t) === key)?.t ?? key;
  return {
    missing: a.filter((k) => !b.includes(k)).map((k) => label(ref.headings, k)),
    extra: b.filter((k) => !a.includes(k)).map((k) => label(act.headings, k)),
    moved: a.filter((k) => b.includes(k) && !inOrder.has(k)).map((k) => label(ref.headings, k)),
  };
}

function compareIcons(ref, act) {
  const out = { changed: [], missing: [], extra: [] };
  const actLeft = [...act.icons];
  const take = (pred) => {
    const i = actLeft.findIndex(pred);
    return i >= 0 ? actLeft.splice(i, 1)[0] : null;
  };
  const refLeft = [];
  for (const r of ref.icons) if (!take((a) => a.h === r.h && (a.label === r.label || !r.label))) refLeft.push(r);
  for (const r of refLeft) {
    const sameLabel = r.label ? take((a) => a.label === r.label) : null;
    if (sameLabel) out.changed.push({ label: r.label, ref: r.sel, actual: sameLabel.sel });
    else if (!take((a) => a.h === r.h)) out.missing.push({ label: r.label, ref: r.sel, y: r.box.y });
  }
  out.extra = actLeft.map((a) => ({ label: a.label, actual: a.sel, y: a.box.y }));
  return out;
}

function lintTokens(samples) {
  const issues = new Map();
  const near = (list, v) => list.some((t) => Math.abs(t - v) <= tol.px);
  const colors = (tokens.colors ?? []).map(hexToRgb);
  for (const s of samples) {
    let bad = false;
    if (['color', 'background', 'borderColor'].includes(s.prop) && colors.length) {
      const rgb = hexToRgb(s.value.split('/')[0]);
      bad = !colors.some((c) => deltaE(c, rgb) <= tol.deltaE);
    } else if (s.prop === 'spacing' && tokens.spacing) bad = !near(tokens.spacing, Math.abs(px(s.value)));
    else if (s.prop === 'radius' && tokens.radius) bad = !near(tokens.radius, px(s.value)) && px(s.value) < 999;
    else if (s.prop === 'fontSize' && tokens.fontSizes) bad = !near(tokens.fontSizes, px(s.value));
    else if (s.prop === 'fontFamily' && tokens.fontFamilies) bad = !tokens.fontFamilies.some((f) => f.toLowerCase() === s.value.toLowerCase());
    if (!bad) continue;
    const key = `${s.prop}|${s.value}`;
    const g = issues.get(key) ?? { prop: s.prop, value: s.value, count: 0, examples: [] };
    g.count++;
    if (g.examples.length < 2) g.examples.push(s.sel);
    issues.set(key, g);
  }
  return [...issues.values()].sort((a, b) => b.count - a.count);
}

// ---------- pixels ----------
function readPng(file) {
  return PNG.sync.read(fs.readFileSync(file));
}

function palette(png) {
  const counts = new Map();
  const { data } = png;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] === 255 && data[i + 1] === 0 && data[i + 2] === 255) continue; // mask colour
    const key = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const total = data.length / 4;
  return [...counts.entries()]
    .map(([k, n]) => ({ rgb: [(k >> 16) & 255, (k >> 8) & 255, k & 255], share: n / total }))
    .filter((c) => c.share >= 0.002)
    .sort((a, b) => b.share - a.share)
    .slice(0, 24);
}

// Merge near-identical shades (gradients, anti-aliasing) into one entry.
function cluster(colors) {
  const groups = [];
  for (const c of colors) {
    const g = groups.find((x) => deltaE(x.rgb, c.rgb) <= 8);
    if (g) {
      g.share += c.share;
      g.shades.push(c.rgb);
    } else groups.push({ rgb: c.rgb, share: c.share, shades: [c.rgb] });
  }
  return groups;
}

function comparePalettes(refPng, actPng) {
  const ref = palette(refPng);
  const act = palette(actPng);
  const nearest = (c, list) => list.reduce((best, x) => Math.min(best, deltaE(c.rgb, x.rgb)), Infinity);
  const nearestHex = (c) => toHex(ref.reduce((b, x) => (deltaE(c.rgb, x.rgb) < deltaE(c.rgb, b.rgb) ? x : b), ref[0] ?? c).rgb);
  const fmt = (g) => ({
    color: g.shades.length > 1 ? `${toHex(g.rgb)} (+${g.shades.length - 1} shades)` : toHex(g.rgb),
    share: +(g.share * 100).toFixed(1),
  });
  return {
    unexpected: cluster(act.filter((c) => nearest(c, ref) > 5)).map((g) => ({ ...fmt(g), nearestRef: nearestHex(g) })),
    missing: cluster(ref.filter((c) => c.share >= 0.005 && nearest(c, act) > 5)).map(fmt),
  };
}

function cropTo(png, w, h) {
  const out = new PNG({ width: w, height: h });
  for (let y = 0; y < h; y++) {
    const srcStart = (y * png.width) * 4;
    png.data.copy(out.data, y * w * 4, srcStart, srcStart + Math.min(w, png.width) * 4);
  }
  return out;
}

function blit(src, dst, sx, sy, w, h, dx, dy) {
  for (let y = 0; y < h; y++) {
    if (sy + y >= src.height || dy + y >= dst.height) break;
    const from = ((sy + y) * src.width + sx) * 4;
    src.data.copy(dst.data, ((dy + y) * dst.width + dx) * 4, from, from + Math.min(w, src.width - sx) * 4);
  }
}

function pixelDiff(refPng, actPng, job) {
  const w = Math.min(refPng.width, actPng.width);
  const h = Math.min(refPng.height, actPng.height);
  const a = cropTo(refPng, w, h);
  const b = cropTo(actPng, w, h);
  const diff = new PNG({ width: w, height: h });
  const changed = pixelmatch(a.data, b.data, diff.data, w, h, { threshold: cfg.pixel?.threshold ?? 0.1, includeAA: false });
  const diffFile = path.join(outDir, 'shots', `${job.id}.diff.png`);
  fs.writeFileSync(diffFile, PNG.sync.write(diff));

  // Regions: grid cells with many changed pixels, merged into rectangles.
  const cell = 32;
  const cols = Math.ceil(w / cell);
  const rows = Math.ceil(h / cell);
  const hot = new Uint8Array(cols * rows);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (diff.data[i] > 200 && diff.data[i + 1] < 100) hot[Math.floor(y / cell) * cols + Math.floor(x / cell)]++;
    }
  const mark = hot.map((n) => (n > cell * cell * 0.03 ? 1 : 0));
  const seen = new Uint8Array(cols * rows);
  const regions = [];
  for (let i = 0; i < mark.length; i++) {
    if (!mark[i] || seen[i]) continue;
    const stack = [i];
    seen[i] = 1;
    let [x0, y0, x1, y1] = [Infinity, Infinity, -1, -1];
    while (stack.length) {
      const c = stack.pop();
      const cx = c % cols;
      const cy = Math.floor(c / cols);
      x0 = Math.min(x0, cx);
      y0 = Math.min(y0, cy);
      x1 = Math.max(x1, cx);
      y1 = Math.max(y1, cy);
      for (const [nx, ny] of [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]]) {
        const n = ny * cols + nx;
        if (nx >= 0 && ny >= 0 && nx < cols && ny < rows && mark[n] && !seen[n]) {
          seen[n] = 1;
          stack.push(n);
        }
      }
    }
    regions.push({ x: x0 * cell, y: y0 * cell, w: Math.min((x1 + 1) * cell, w) - x0 * cell, h: Math.min((y1 + 1) * cell, h) - y0 * cell });
  }
  regions.sort((p, q) => q.w * q.h - p.w * p.h);

  // Side-by-side crops: reference | actual | diff.
  const crops = regions.slice(0, cfg.pixel?.maxCrops ?? 6).map((r, i) => {
    const pad = 16;
    const x = Math.max(0, r.x - pad);
    const y = Math.max(0, r.y - pad);
    const cw = Math.min(w - x, r.w + pad * 2);
    const ch = Math.min(h - y, r.h + pad * 2, 700);
    const gap = 8;
    const out = new PNG({ width: cw * 3 + gap * 2, height: ch, fill: true });
    out.data.fill(255);
    blit(a, out, x, y, cw, ch, 0, 0);
    blit(b, out, x, y, cw, ch, cw + gap, 0);
    blit(diff, out, x, y, cw, ch, (cw + gap) * 2, 0);
    const file = path.join(outDir, 'crops', `${job.id}.${i + 1}.png`);
    fs.writeFileSync(file, PNG.sync.write(out));
    return { ...r, file: path.relative(outDir, file) };
  });

  const percent = +((changed / (w * h)) * 100).toFixed(2);
  const shifted = Math.abs(refPng.height - actPng.height) > 0.02 * refPng.height || percent > 30;
  return {
    percent,
    note: shifted ? 'Layout shifted (height or most pixels differ): pixel regions are not meaningful; fix styles, text and sections first.' : null,
    heightRef: refPng.height,
    heightActual: actPng.height,
    regions: regions.length,
    crops,
    diff: path.relative(outDir, diffFile),
  };
}

// ---------- job ----------
async function runJob(browser, job) {
  const { pageCfg } = job;
  const result = { id: job.id, page: pageCfg.name, viewport: job.viewport.name, theme: job.theme, locale: job.locale, blocking: 0 };
  const actual = await capture(browser, pageCfg.actual, job, 'actual');
  result.consoleErrors = actual.errors;
  const baselineFile = path.join(outDir, 'baseline', `${job.id}.png`);

  let refData = null;
  let refPng = null;
  const ref = pageCfg.reference;
  if (useBaseline) {
    if (!fs.existsSync(baselineFile)) result.note = 'No baseline yet: run with --save-baseline after approval.';
    else refPng = readPng(baselineFile);
  } else if (ref?.url) {
    const r = await capture(browser, ref, job, 'reference');
    refData = r.data;
    refPng = readPng(r.shot);
  } else if (ref?.image) {
    const file = path.resolve(baseDir, fill(ref.image, job));
    if (fs.existsSync(file)) refPng = readPng(file);
    else result.note = `Reference image not found: ${path.relative(baseDir, file)}`;
  }

  const act = actual.data;
  const actPng = readPng(actual.shot);

  if (refData) {
    const { pairs, copy, missing, extra } = pairTexts(refData.texts, act.texts);
    const styleDiffs = [];
    for (const [r, a] of pairs) {
      const where = r.t.slice(0, 40);
      compareStyle(r.st, a.st).forEach((d) => styleDiffs.push({ ...d, where }));
      if (r.surface && a.surface) compareStyle(r.surface, a.surface).forEach((d) => styleDiffs.push({ ...d, prop: `surface.${d.prop}`, where }));
      else if (!!r.surface !== !!a.surface) styleDiffs.push({ prop: 'surface', kind: 'color', ref: r.surface ? 'card/button' : 'none', actual: a.surface ? 'card/button' : 'none', where });
    }
    const uiDiffs = [];
    const uiMissing = [];
    for (const [name, r] of Object.entries(refData.uis)) {
      const a = act.uis[name];
      if (!a) uiMissing.push(name);
      else compareStyle(r.st, a.st).forEach((d) => uiDiffs.push({ ...d, where: `[data-ui=${name}]` }));
    }
    result.text = { matched: pairs.length, missing: missing.map((m) => ({ t: m.t, sel: m.sel })), extra: extra.map((e) => ({ t: e.t, sel: e.sel })), copyChanged: copy };
    result.styles = groupDiffs([...styleDiffs, ...uiDiffs]);
    result.dataUi = { compared: Object.keys(refData.uis).length, missing: uiMissing, suggest: refData.textless.map((t) => `${t.sel} (${t.box.w}x${t.box.h} at y=${t.box.y})`) };
    result.structure = compareStructure(refData, act);
    result.icons = compareIcons(refData, act);
  }

  if (refPng) {
    result.palette = comparePalettes(refPng, actPng);
    if (refPng.width === actPng.width) result.pixels = pixelDiff(refPng, actPng, job);
    else result.pixels = { note: `Width differs: reference ${refPng.width}px, actual ${actPng.width}px. Export the reference at the viewport width.` };
  }

  if (tokens) result.tokens = lintTokens(act.samples);
  result.layout = { overflowX: act.overflowX, offscreen: act.offscreen, clipped: act.clipped, smallTargets: act.smallTargets };
  if (actual.a11y) result.a11y = actual.a11y;

  if (saveBaseline) {
    fs.mkdirSync(path.dirname(baselineFile), { recursive: true });
    fs.copyFileSync(actual.shot, baselineFile);
  }

  // Blocking rules (agreed policy): colours, icons, text, sections, fonts and spacing within tolerance,
  // serious/critical accessibility, overflow. Pixel % and sizes are informational.
  const blockKinds = new Set(['color', 'font', 'spacing']);
  result.blocking =
    (result.styles?.filter((d) => blockKinds.has(d.kind)).length ?? 0) +
    (result.text ? result.text.missing.length + result.text.extra.length + result.text.copyChanged.length : 0) +
    (result.structure ? result.structure.missing.length + result.structure.extra.length + result.structure.moved.length : 0) +
    (result.icons ? result.icons.changed.length + result.icons.missing.length + result.icons.extra.length : 0) +
    (result.dataUi?.missing.length ?? 0) +
    (result.palette ? result.palette.unexpected.length : 0) +
    (result.tokens?.length ?? 0) +
    (result.a11y?.filter((v) => ['serious', 'critical'].includes(v.impact)).length ?? 0) +
    (result.layout.overflowX ? 1 : 0) +
    result.layout.offscreen.length +
    result.layout.clipped.length +
    // Against an approved baseline the pixels are the spec: any changed region blocks.
    (useBaseline && result.pixels?.regions ? result.pixels.regions : 0);
  return result;
}

// ---------- report ----------
function report(results) {
  const lines = ['# ui-verify report', ''];
  lines.push('| Job | Result | Styles | Text | Sections | Icons | Colors | Tokens | A11y | Layout | Pixels |');
  lines.push('|---|---|---|---|---|---|---|---|---|---|---|');
  for (const r of results) {
    const n = (v) => (v === undefined ? '-' : v);
    lines.push(
      `| ${r.id} | ${r.error ? 'ERROR' : r.blocking ? `FAIL (${r.blocking})` : 'PASS'} | ${n(r.styles?.length)} | ${r.text ? r.text.missing.length + r.text.extra.length + r.text.copyChanged.length : '-'} | ${r.structure ? r.structure.missing.length + r.structure.extra.length + r.structure.moved.length : '-'} | ${r.icons ? r.icons.changed.length + r.icons.missing.length + r.icons.extra.length : '-'} | ${n(r.palette?.unexpected.length)} | ${n(r.tokens?.length)} | ${r.a11y ? r.a11y.filter((v) => ['serious', 'critical'].includes(v.impact)).length + '/' + r.a11y.length : '-'} | ${(r.layout?.overflowX ? 1 : 0) + (r.layout?.offscreen.length ?? 0) + (r.layout?.clipped.length ?? 0)} | ${r.pixels?.percent !== undefined ? r.pixels.percent + '%' : '-'} |`,
    );
  }
  const list = (title, items, fmt) => {
    if (!items?.length) return;
    lines.push(`**${title}** (${items.length})`);
    items.slice(0, maxItems).forEach((x) => lines.push(`- ${fmt(x)}`));
    if (items.length > maxItems) lines.push(`- … ${items.length - maxItems} more in report.json`);
    lines.push('');
  };
  for (const r of results) {
    lines.push('', `## ${r.id}`, '');
    if (r.error) {
      lines.push(`Error: ${r.error}`);
      continue;
    }
    if (r.note) lines.push(`Note: ${r.note}`, '');
    list('Style differences (reference → actual)', r.styles, (d) => `${d.kind} \`${d.prop}\`: ${d.ref} → ${d.actual} on ${d.count} element(s), e.g. ${d.examples.map((e) => `"${e}"`).join(', ')}`);
    list('Missing text (in reference, not in actual)', r.text?.missing, (t) => `"${t.t}" (${t.sel})`);
    list('Extra text (in actual, not in reference)', r.text?.extra, (t) => `"${t.t}" (${t.sel})`);
    list('Copy changed', r.text?.copyChanged, (c) => `"${c.ref}" → "${c.actual}"`);
    list('Missing sections/headings', r.structure?.missing, (t) => `"${t}"`);
    list('Extra sections/headings', r.structure?.extra, (t) => `"${t}"`);
    list('Sections out of order', r.structure?.moved, (t) => `"${t}"`);
    list('Different icons', r.icons?.changed, (i) => `near "${i.label}": ${i.ref} → ${i.actual}`);
    list('Missing icons', r.icons?.missing, (i) => `near "${i.label}" (${i.ref}, y=${i.y})`);
    list('Extra icons', r.icons?.extra, (i) => `near "${i.label}" (${i.actual}, y=${i.y})`);
    list('Unexpected colors on screen (not in reference)', r.palette?.unexpected, (c) => `${c.color} covers ${c.share}% (nearest reference ${c.nearestRef})`);
    list('Reference colors missing on screen', r.palette?.missing, (c) => `${c.color} (${c.share}% of reference)`);
    list('Off-token values', r.tokens, (t) => `${t.prop} ${t.value} ×${t.count}, e.g. ${t.examples.join(', ')}`);
    list('data-ui names missing in actual', r.dataUi?.missing, (n) => n);
    list('Uncompared reference surfaces without text (add data-ui + map)', r.dataUi?.suggest, (s) => s);
    if (r.layout?.overflowX) lines.push('**Horizontal overflow**: the page scrolls sideways.', '');
    list('Elements outside the viewport', r.layout?.offscreen, (o) => `${o.sel} (x=${o.box.x}, w=${o.box.w})`);
    list('Clipped text', r.layout?.clipped, (c) => `${c.sel}: "${c.text}"`);
    list('Small tap targets (<44px, info)', r.layout?.smallTargets, (t) => `${t.sel} ${t.size}`);
    list('Accessibility', r.a11y, (v) => `[${v.impact}] ${v.id}: ${v.help} ×${v.count} (${v.target})`);
    list('Console errors', r.consoleErrors, (e) => e);
    if (r.pixels?.percent !== undefined) {
      lines.push(`**Pixels (info)**: ${r.pixels.percent}% differ, ${r.pixels.regions} region(s); heights ${r.pixels.heightRef} vs ${r.pixels.heightActual}px. Diff: ${r.pixels.diff}`);
      if (r.pixels.note) lines.push(`- ${r.pixels.note}`);
      else r.pixels.crops.forEach((c) => lines.push(`- crop (ref | actual | diff) at x=${c.x}, y=${c.y}, ${c.w}x${c.h}: ${c.file}`));
      lines.push('');
    } else if (r.pixels?.note) lines.push(`Pixels: ${r.pixels.note}`, '');
  }
  return lines.join('\n');
}

// ---------- main ----------
const onlyPage = opt('page');
const onlyViewport = opt('viewport');
const onlyTheme = opt('theme');
const jobs = [];
for (const pageCfg of cfg.pages ?? []) {
  if (onlyPage && pageCfg.name !== onlyPage) continue;
  if (!pageCfg.actual?.url) fail(`Page "${pageCfg.name}" has no actual.url`);
  for (const viewport of pageCfg.viewports ?? viewports) {
    if (onlyViewport && viewport.name !== onlyViewport) continue;
    for (const theme of pageCfg.themes ?? themes) {
      if (onlyTheme && theme !== onlyTheme) continue;
      for (const locale of pageCfg.locales ?? locales) {
        const id = [pageCfg.name, viewport.name, theme, locale].filter(Boolean).join('-');
        jobs.push({ id, pageCfg, viewport, theme, locale });
      }
    }
  }
}
if (!jobs.length) fail('No jobs: check pages, --page, --viewport and --theme.');

for (const dir of ['shots', 'crops']) {
  fs.rmSync(path.join(outDir, dir), { recursive: true, force: true });
  fs.mkdirSync(path.join(outDir, dir), { recursive: true });
}

const started = Date.now();
const browser = await chromium.launch();
let results;
try {
  results = await pool(jobs, cfg.concurrency ?? 4, async (job) => {
    try {
      return await runJob(browser, job);
    } catch (e) {
      return { id: job.id, error: String(e.message ?? e).split('\n')[0], blocking: 1 };
    }
  });
} finally {
  await browser.close();
}

fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(results, null, 2));
const md = report(results);
fs.writeFileSync(path.join(outDir, 'report.md'), md);
const failed = results.filter((r) => r.blocking);
console.log(md.split('\n').slice(0, results.length + 3).join('\n'));
console.log(`\n${results.length} job(s) in ${((Date.now() - started) / 1000).toFixed(1)}s. ${failed.length ? `${failed.length} failing.` : 'All pass.'} Full report: ${path.relative(process.cwd(), path.join(outDir, 'report.md'))}`);
process.exit(failed.length ? 1 : 0);
