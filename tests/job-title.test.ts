import assert from 'node:assert/strict';
import test from 'node:test';
import { JOB_TITLE_MAX_LENGTH, normalizeJobTitle } from '../src/lib/job-title';
import { parseInquirySalesContact, parseStoredInquirySalesContact } from '../src/lib/inquiry-sales-contact';

test('a job title is trimmed, spaces collapse, and empty means none', () => {
  assert.equal(normalizeJobTitle('Senior Sales Representative'), 'Senior Sales Representative');
  assert.equal(normalizeJobTitle('  Senior   Sales\nRepresentative \t'), 'Senior Sales Representative');
  assert.equal(normalizeJobTitle('销售经理'), '销售经理');
  for (const empty of ['', '   ', '\n', null, undefined]) {
    assert.equal(normalizeJobTitle(empty), null, JSON.stringify(empty));
  }
});

test('a job title that cannot be shown is refused', () => {
  assert.equal(normalizeJobTitle('x'.repeat(JOB_TITLE_MAX_LENGTH)), 'x'.repeat(JOB_TITLE_MAX_LENGTH));
  for (const bad of [
    'x'.repeat(JOB_TITLE_MAX_LENGTH + 1),
    'Sales\u0000Manager',
    // A right-to-left override could make the title read as something else.
    'Sales \u202EreganaM',
    'Sales\u200BManager',
    42,
    { title: 'Sales' },
  ]) {
    assert.equal(normalizeJobTitle(bad), undefined, JSON.stringify(bad));
  }
});

test('the thank-you contact carries the job title when there is a usable one', () => {
  const contact = {
    name: 'Isla Zhang',
    title: 'Senior Sales Representative',
    email: 'isla@example.test',
    otherEmail: 'bolen7@example.test',
  };
  assert.deepEqual(parseInquirySalesContact({ ...contact, title: ' Senior  Sales Representative ' }), contact);
  assert.deepEqual(parseStoredInquirySalesContact(JSON.stringify(contact)), contact);
  // No title, an empty one or a bad one: the contact stands without it.
  const { title: _title, ...withoutTitle } = contact;
  for (const title of [undefined, null, '', '   ', 'x'.repeat(JOB_TITLE_MAX_LENGTH + 1), 'A\u202EB', 7]) {
    assert.deepEqual(parseInquirySalesContact({ ...contact, title }), withoutTitle, String(title));
  }
});
