// Source-level accessibility and responsive-layout checks: styles.css and
// index.html are inspected directly (no browser available in this suite).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { JSDOM } from 'jsdom';

const APP_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const css = readFileSync(join(APP_ROOT, 'styles.css'), 'utf8');
const html = readFileSync(join(APP_ROOT, 'index.html'), 'utf8');

test('stylesheet ships visibility, focus and responsive safeguards', () => {
  // The systemic fix for the result-state bug: hidden must win over any
  // author display rule (.panel-body/.block/.field-error/.alert-stale).
  assert.match(css, /\[hidden\]\s*\{\s*display:\s*none\s*!important/,
    'global [hidden] override present');
  // Keyboard focus indicators.
  assert.match(css, /:focus-visible/, 'focus-visible styles present');
  // Motion preference.
  assert.match(css, /prefers-reduced-motion/, 'reduced-motion support present');
  // Horizontal scrolling for wide data tables (no page-level overflow).
  assert.match(css, /\.table-scroll\s*\{\s*overflow-x:\s*auto/,
    'table scroll wrapper present');
  assert.match(css, /\.slice-table-scroll\s*\{[^}]*overflow/,
    'slice table already scrollable');
  // Responsive breakpoints from the audit checklist.
  assert.match(css, /@media\s*\(max-width:\s*1023px\)/, 'tablet breakpoint');
  assert.match(css, /@media\s*\(max-width:\s*760px\)/, 'mobile breakpoint');
  assert.match(css, /@media\s*\(max-width:\s*420px\)/, 'small-phone breakpoint');
});

test('every form control and button has an accessible name', () => {
  const dom = new JSDOM(html, { url: 'http://localhost/' });
  const doc = dom.window.document;
  const controls = [...doc.querySelectorAll('input, select, textarea')];
  const nameless = controls.filter((control) => {
    if (control.type === 'hidden') return false;
    if (control.hasAttribute('hidden')) return false; // e.g. programmatic file input
    const labelled = control.labels && control.labels.length > 0;
    const named = labelled ||
      control.getAttribute('aria-label') ||
      control.getAttribute('aria-labelledby') ||
      control.getAttribute('title');
    return !named;
  });
  assert.deepEqual(
    nameless.map((c) => c.id || c.name || c.type),
    [],
    'every input/select/textarea is labelled',
  );

  const namelessButtons = [...doc.querySelectorAll('button')].filter((btn) =>
    !btn.textContent.trim() &&
    !btn.getAttribute('aria-label') &&
    !btn.getAttribute('aria-labelledby') &&
    !btn.getAttribute('title'));
  assert.deepEqual(
    namelessButtons.map((b) => b.id || b.className),
    [],
    'every button has visible or accessible text',
  );
});

test('the page declares landmarks and skip navigation', () => {
  const dom = new JSDOM(html, { url: 'http://localhost/' });
  const doc = dom.window.document;
  assert.ok(doc.querySelector('a.skip-link[href="#main"]'), 'skip link to the main landmark');
  assert.ok(doc.querySelector('main'), 'main landmark present');
  assert.ok(doc.querySelectorAll('section[aria-labelledby]').length >= 3,
    'labelled sections present');
  assert.ok(doc.querySelector('[aria-live]'),
    'live region present for preset descriptions');
  const noLabelSections = [...doc.querySelectorAll('section')]
    .filter((s) => !s.getAttribute('aria-label') && !s.getAttribute('aria-labelledby'));
  assert.deepEqual(noLabelSections.map((s) => s.id), [],
    'every section has an accessible name');
});
