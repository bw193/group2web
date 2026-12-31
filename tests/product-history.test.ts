import assert from 'node:assert/strict';
import { descriptionToText } from '../src/lib/description-images';
import {
  accountLabel,
  condenseDiff,
  diffPhotos,
  diffSpecs,
  diffWords,
  summarizeChanges,
  type DiffPart,
  type ProductFieldChange,
  type SpecPair,
} from '../src/lib/product-history';

function test(name: string, fn: () => void) {
  fn();
  console.log(`ok - ${name}`);
}

/** Marks a diff up as text: [-removed-] {+added+}. */
const show = (parts: DiffPart[]) =>
  parts
    .map((part) => {
      const text = part.text.trim();
      return part.kind === 'removed' ? `[-${text}-]` : part.kind === 'added' ? `{+${text}+}` : text;
    })
    .join(' ');

test('a one-word edit marks only that word', () => {
  assert.equal(
    show(diffWords('Round LED mirror with explosion-proof glass', 'Round LED mirror with shatterproof glass')),
    'Round LED mirror with [-explosion-proof-] {+shatterproof+} glass',
  );
});

test('added and removed words at either end', () => {
  assert.equal(show(diffWords('LED mirror', 'Oval LED mirror T604')), '{+Oval+} LED mirror {+T604+}');
  assert.equal(show(diffWords('Oval LED mirror T604', 'LED mirror')), '[-Oval-] LED mirror [-T604-]');
  assert.equal(show(diffWords('', 'New text')), '{+New text+}');
  assert.equal(show(diffWords('Old text', '')), '[-Old text-]');
});

test('both texts can be read back from a diff', () => {
  const before = 'The slim frame suits a small bathroom. It has a warm light and a defogger, and it hangs both ways up.';
  const after = 'The slim black frame suits any bathroom. It has a warm light, a defogger and a dimmer; it hangs both ways.';
  const parts = diffWords(before, after);
  const read = (skip: DiffPart['kind']) =>
    parts.filter((part) => part.kind !== skip).map((part) => part.text.trim()).join(' ');
  assert.equal(read('added'), before);
  assert.equal(read('removed'), after);
});

test('changes a word or two apart read as one change', () => {
  assert.equal(
    show(diffWords('A mirror for the small guest bathroom at home today', 'A mirror for the large main bathroom at home today')),
    'A mirror for the [-small guest-] {+large main+} bathroom at home today',
  );
  assert.equal(
    show(diffWords('one two three red the round five six seven', 'one two three blue the oval five six seven')),
    'one two three [-red the round-] {+blue the oval+} five six seven',
  );
});

test('a rewritten text shows as old, then new', () => {
  assert.equal(
    show(diffWords('Elevate your vanity with our elegant mirror', 'Model 0068LK has a gold frame above the basin')),
    '[-Elevate your vanity with our elegant mirror-] {+Model 0068LK has a gold frame above the basin+}',
  );
});

test('spacing alone is not a change', () => {
  assert.deepEqual(diffWords('Round  LED\nmirror', 'Round LED mirror').map((part) => part.kind), ['same']);
});

test('very long texts are not compared word by word', () => {
  const before = Array.from({ length: 4000 }, (_, i) => `old${i}`).join(' ');
  const after = Array.from({ length: 4000 }, (_, i) => `new${i}`).join(' ');
  assert.deepEqual(diffWords(before, after).map((part) => part.kind), ['removed', 'added']);
});

test('long unchanged stretches shrink to the words around a change', () => {
  const lead = Array.from({ length: 40 }, (_, i) => `a${i}`).join(' ');
  const rest = Array.from({ length: 40 }, (_, i) => `z${i}`).join(' ');
  const parts = condenseDiff(diffWords(`${lead} old ${rest}`, `${lead} new ${rest}`), 3);
  assert.equal(show(parts), '… a37 a38 a39 [-old-] {+new+} z0 z1 z2 …');
  const short = diffWords('one two old three four', 'one two new three four');
  assert.deepEqual(condenseDiff(short, 3), short);
});

test('a description reads as one line per paragraph, item and photo', () => {
  assert.equal(
    descriptionToText(
      '<h2>Half&nbsp;Moon &amp; Co</h2><p>A <strong>bold</strong>er\n mirror</p><ul><li><p>One</p></li><li>Two</li></ul>'
      + '<figure data-description-image=""><img src="https://x.test/products/half-1.webp" alt="Mirror > 60 cm &quot;tall&quot;"><figcaption>Mirror</figcaption></figure>'
      + '<table><tbody><tr><td>Size</td><td>60</td></tr></tbody></table>',
    ),
    'Half Moon & Co\nA bolder mirror\nOne\nTwo\n[half-1.webp: Mirror > 60 cm "tall"]\nMirror\nSize 60',
  );
});

test('swapping a photo in a description is a change; restyling text is not', () => {
  const photo = (file: string) => `<p>Text</p><img src="/products/${file}" alt="A round mirror">`;
  assert.notEqual(descriptionToText(photo('a.webp')), descriptionToText(photo('b.webp')));
  assert.equal(descriptionToText('<h2>Title</h2><p>Text</p>'), descriptionToText('<h3 class="x">Title</h3><p><em>Text</em></p>'));
});

const specs: SpecPair[] = [['Size', '60x80'], ['Shape', 'Round'], ['Light', 'Warm']];

test('spec rows are matched by name', () => {
  assert.deepEqual(diffSpecs(specs, [['Size', '60x90'], ['Shape', 'Round'], ['Frame', 'Gold']]), [
    { key: 'Size', before: '60x80', after: '60x90' },
    { key: 'Light', before: 'Warm', after: null },
    { key: 'Frame', before: null, after: 'Gold' },
  ]);
  assert.deepEqual(diffSpecs(specs, [specs[2], specs[0], specs[1]]), []);
});

test('a spec name used twice keeps both rows', () => {
  assert.deepEqual(diffSpecs([['Size', 'S'], ['Size', 'M']], [['Size', 'S'], ['Size', 'L']]), [
    { key: 'Size', before: 'M', after: 'L' },
  ]);
});

test('photos: added, removed, reordered and a new main photo', () => {
  const a = { url: 'a', main: true };
  const b = { url: 'b', main: false };
  const c = { url: 'c', main: false };
  assert.deepEqual(diffPhotos([a, b], [a, c]), { removed: ['b'], added: ['c'], mainChanged: false, reordered: false });
  assert.deepEqual(diffPhotos([a, b, c], [a, c, b]), { removed: [], added: [], mainChanged: false, reordered: true });
  assert.deepEqual(diffPhotos([a, b], [{ url: 'a', main: false }, { url: 'b', main: true }]), {
    removed: [], added: [], mainChanged: true, reordered: false,
  });
  assert.deepEqual(diffPhotos([a, b, b], [a, b]), { removed: ['b'], added: [], mainChanged: false, reordered: false });
});

test('a summary lists fields in form order, with English first', () => {
  const change = (field: string, locale: string | null) =>
    ({ field, locale, before: 'x', after: 'y' }) as ProductFieldChange;
  assert.deepEqual(
    summarizeChanges([
      change('specs', 'de'), change('is_active', null), change('short_description', 'de'),
      change('name', 'fr'), change('short_description', 'en'), change('short_description', 'es'),
    ]),
    [
      { field: 'name', locales: ['fr'] },
      { field: 'short_description', locales: ['en', 'es', 'de'] },
      { field: 'is_active', locales: [] },
      { field: 'specs', locales: ['de'] },
    ],
  );
});

test('accounts that share a full name stay apart', () => {
  assert.equal(accountLabel({ fullName: 'Betty', username: 'betty' }), 'Betty');
  assert.equal(accountLabel({ fullName: 'Sam Lee', username: 'SL26' }), 'Sam Lee (SL26)');
});
