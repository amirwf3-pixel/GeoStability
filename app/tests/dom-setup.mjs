// Shared jsdom bootstrap for frontend tests. Each test file runs in its
// own process, so installing globals here is safe.

import { JSDOM, VirtualConsole } from 'jsdom';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const APP_ROOT = join(here, '..');

export function setupDom() {
  const html = readFileSync(join(APP_ROOT, 'index.html'), 'utf8');
  const virtualConsole = new VirtualConsole();
  // jsPDF probes canvas APIs jsdom does not implement; keep test output clean.
  virtualConsole.on('jsdomError', () => {});
  const dom = new JSDOM(html, {
    url: 'http://localhost/',
    pretendToBeVisual: true,
    runScripts: 'outside-only',
    virtualConsole,
  });
  const g = globalThis;
  g.window = dom.window;
  g.document = dom.window.document;
  g.XMLSerializer = dom.window.XMLSerializer;
  g.Node = dom.window.Node;
  g.Element = dom.window.Element;
  g.HTMLElement = dom.window.HTMLElement;
  g.Event = dom.window.Event;
  g.CustomEvent = dom.window.CustomEvent;
  g.MouseEvent = dom.window.MouseEvent;
  g.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);
  // jsdom lacks scrolling helpers used for focus management.
  dom.window.scrollTo = () => {};
  dom.window.Element.prototype.scrollIntoView = () => {};
  g.requestAnimationFrame = dom.window.requestAnimationFrame.bind(dom.window);
  g.cancelAnimationFrame = dom.window.cancelAnimationFrame.bind(dom.window);
  return dom;
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Inject the real application stylesheet into the jsdom document so
 * getComputedStyle reflects production cascade behaviour (in particular
 * the global [hidden] override vs author display rules).
 */
export function injectStyles(dom) {
  const style = dom.window.document.createElement('style');
  style.textContent = readFileSync(join(APP_ROOT, 'styles.css'), 'utf8');
  dom.window.document.head.append(style);
  return style;
}

/** Poll until fn() is truthy; throws after timeout (slow-runner safe). */
export async function waitUntil(fn, { timeout = 8000, interval = 20, label = 'condition' } = {}) {
  const start = Date.now();
  for (;;) {
    let ok = false;
    try {
      ok = Boolean(fn());
    } catch {
      ok = false;
    }
    if (ok) return;
    if (Date.now() - start > timeout) {
      throw new Error(`Timed out after ${timeout}ms waiting for ${label}`);
    }
    await sleep(interval);
  }
}
