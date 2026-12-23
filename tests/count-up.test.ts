import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import CountUp from '../src/components/public/CountUp';

function test(name: string, fn: () => void) {
  fn();
  console.log(`ok - ${name}`);
}

// tsx compiles components with the classic JSX runtime, which expects a global React.
(globalThis as { React?: unknown }).React = React;

function serverHtml(locale: string, to: number, suffix?: string) {
  return renderToStaticMarkup(
    React.createElement(NextIntlClientProvider, {
      locale,
      messages: {},
      children: React.createElement(CountUp, { to, suffix }),
    }),
  );
}

function serverText(locale: string, to: number, suffix?: string) {
  return serverHtml(locale, to, suffix).replace(/<[^>]+>/g, '');
}

test('the page code holds the real number, not the 0 a count starts from', () => {
  assert.equal(serverText('en', 48000), '48,000');
  assert.equal(serverText('en', 200, '+'), '200+');
});

test('numbers follow the language of the page, not of the browser or server', () => {
  assert.equal(serverText('de', 48000), '48.000');
  assert.equal(serverText('es', 48000), '48.000');
  assert.equal(serverText('fr', 48000), '48\u202f000');
  assert.equal(serverText('he', 2000000), '2,000,000');
});

test('the moving figure is painted by an empty element, never page text', () => {
  assert.match(serverHtml('en', 48000), /<span aria-hidden="true"><\/span><span>48,000<\/span>/);
});

test('the real number stays readable for screen readers and text tools while it counts', () => {
  const css = readFileSync('src/app/globals.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = css.match(/^\.count-up[^{]*\{[^}]*\}/gm) ?? [];
  assert.ok(rules.length > 0, 'the .count-up rules moved out of globals.css');
  assert.doesNotMatch(rules.join('\n'), /visibility|display:\s*none/);
});
