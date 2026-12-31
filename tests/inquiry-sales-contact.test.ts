import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createTranslator } from 'next-intl';
import {
  INQUIRY_ADMIN_EMAIL,
  parseInquirySalesContact,
  parseStoredInquirySalesContact,
} from '../src/lib/inquiry-sales-contact';
import { settleWithin } from '../src/lib/utils';

test('a sales contact needs a name and a plausible email address', () => {
  assert.deepEqual(
    parseInquirySalesContact({ name: '  Carrie ', email: ' bolen1@example.test ', id: 5 }),
    { name: 'Carrie', email: 'bolen1@example.test' },
  );
  // The shapes the CMS accounts actually use.
  for (const email of ['bolen7@cnjxctm.com', '2961280540@qq.com', 'first.last+sales@mail.example.co.uk']) {
    assert.equal(parseInquirySalesContact({ name: 'Sales', email })?.email, email);
  }

  for (const value of [
    null,
    undefined,
    'Carrie <bolen1@example.test>',
    { name: 'Carrie' },
    { email: 'bolen1@example.test' },
    { name: '   ', email: 'bolen1@example.test' },
    { name: 'x'.repeat(101), email: 'bolen1@example.test' },
    { name: 'Carrie', email: 'not-an-address' },
    { name: 'Carrie', email: 'two words@example.test' },
    { name: 'Carrie', email: 'carrie@localhost' },
    { name: 'Carrie', email: 'carrie@example.test?cc=x@example.test,y@example.test' },
    { name: 'Carrie', email: 'carrie@example.test?cc=boss' },
    { name: 'Carrie', email: 'car%72ie@example.test' },
    { name: 7, email: 'bolen1@example.test' },
  ]) {
    assert.equal(parseInquirySalesContact(value), null, JSON.stringify(value));
  }
});

test('a second address is kept only when it is usable and different', () => {
  assert.deepEqual(
    parseInquirySalesContact({ name: 'Isla Zhang', email: 'isla@example.test', otherEmail: ' bolen7@example.test ' }),
    { name: 'Isla Zhang', email: 'isla@example.test', otherEmail: 'bolen7@example.test' },
  );
  for (const otherEmail of [undefined, null, '', 'ISLA@example.test', 'not-an-address', 'x@example.test?cc=boss', 7]) {
    assert.deepEqual(
      parseInquirySalesContact({ name: 'Isla Zhang', email: 'isla@example.test', otherEmail }),
      { name: 'Isla Zhang', email: 'isla@example.test' },
      String(otherEmail),
    );
  }
  // The second address never stands in for a bad first one.
  assert.equal(parseInquirySalesContact({ name: 'Isla Zhang', email: 'bad', otherEmail: 'bolen7@example.test' }), null);
  const both = { name: 'Isla Zhang', email: 'isla@example.test', otherEmail: 'bolen7@example.test' };
  assert.deepEqual(parseStoredInquirySalesContact(JSON.stringify(both)), both);
});

test('the stored sales contact survives a round trip and ignores bad storage', () => {
  const contact = { name: 'Isla Zhang', email: 'bolen7@example.test' };
  assert.deepEqual(parseStoredInquirySalesContact(JSON.stringify(contact)), contact);
  assert.equal(parseStoredInquirySalesContact(null), null);
  assert.equal(parseStoredInquirySalesContact(''), null);
  assert.equal(parseStoredInquirySalesContact('{not json'), null);
  assert.equal(parseStoredInquirySalesContact('"Carrie"'), null);
});

test('every language names the salesperson and links the admin address', () => {
  for (const locale of ['en', 'de', 'fr', 'es', 'it', 'pt', 'he']) {
    const messages = JSON.parse(readFileSync(`src/i18n/messages/${locale}.json`, 'utf8'));
    const t = createTranslator({ locale, messages, namespace: 'contact' });
    const link = (chunks: unknown) => `[${String(chunks)}]`;

    assert.ok(t('salesContactLabel').trim(), `${locale}: label`);
    for (const key of ['salesFallback', 'salesFallbackGeneral'] as const) {
      const text = t.markup(key, { name: 'Carrie', email: INQUIRY_ADMIN_EMAIL, link });
      assert.ok(text.includes(`[${INQUIRY_ADMIN_EMAIL}]`), `${locale}.${key}: ${text}`);
      assert.ok(!/[{}<>]/.test(text), `${locale}.${key} left a placeholder: ${text}`);
    }
    // Hebrew leaves the name out so the sentence needs no gendered verb.
    if (locale !== 'he') {
      const named = t.markup('salesFallback', { name: 'Carrie', email: INQUIRY_ADMIN_EMAIL, link });
      assert.ok(named.includes('Carrie'), `${locale}: name missing from ${named}`);
    }
  }
});

test('the reply waits for a quick salesperson pick but never for a slow one', async () => {
  let slowCalls = 0;
  const onSlow = () => { slowCalls += 1; };
  assert.equal(await settleWithin(Promise.resolve('Carrie'), 50, onSlow), 'Carrie');
  assert.equal(await settleWithin(Promise.resolve(null), 50, onSlow), null);
  assert.equal(slowCalls, 0);

  let finish!: (value: string) => void;
  const slowPick = new Promise<string>((resolve) => { finish = resolve; });
  assert.equal(await settleWithin(slowPick, 20, onSlow), undefined);
  assert.equal(slowCalls, 1);
  // The email step still gets the late pick.
  finish('Betty');
  assert.equal(await slowPick, 'Betty');
  // Quick results cleared their timers, so onSlow never fires late.
  await new Promise((resolve) => setTimeout(resolve, 80));
  assert.equal(slowCalls, 1);
});
