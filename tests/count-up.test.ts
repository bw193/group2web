import assert from 'node:assert/strict';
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

function serverText(locale: string, to: number, suffix?: string) {
  const html = renderToStaticMarkup(
    React.createElement(NextIntlClientProvider, {
      locale,
      messages: {},
      children: React.createElement(CountUp, { to, suffix }),
    }),
  );
  return html.replace(/<[^>]+>/g, '');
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
