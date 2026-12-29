import assert from 'node:assert/strict';
import test from 'node:test';
import { authorEmail } from '../src/lib/insight-authors';
import { parseInquirySalesContact } from '../src/lib/inquiry-sales-contact';
import { SALES_TEAM, findSalesPerson, inquiryEmailAddresses } from '../src/lib/sales-team';

test('each salesperson is found by the address they sign in with', () => {
  assert.equal(findSalesPerson('bolen7@cnjxctm.com')?.contactEmail, 'isla@chengtaimirror.com');
  assert.equal(findSalesPerson('bolen1@cnjxctm.com')?.contactEmail, 'carrie@chengtaimirror.com');
  assert.equal(findSalesPerson('bolen5@cnjxctm.com')?.contactEmail, 'betty@chengtaimirror.com');
  assert.equal(findSalesPerson(' Bolen7@CNJXCTM.com ')?.contactEmail, 'isla@chengtaimirror.com');
  // Not on the list: the thank-you page shows its general line.
  for (const signIn of ['chengtaimirror@gmail.com', 'admin@chengtai.com', '', null, undefined]) {
    assert.equal(findSalesPerson(signIn), null);
  }
});

test('the inquiry email goes to both mailboxes of a salesperson', () => {
  assert.deepEqual(inquiryEmailAddresses('bolen7@cnjxctm.com'), ['isla@chengtaimirror.com', 'bolen7@cnjxctm.com']);
  assert.deepEqual(inquiryEmailAddresses('bolen1@cnjxctm.com'), ['carrie@chengtaimirror.com', 'bolen1@cnjxctm.com']);
  assert.deepEqual(inquiryEmailAddresses('bolen5@cnjxctm.com'), ['betty@chengtaimirror.com', 'bolen5@cnjxctm.com']);
  // Anyone else keeps getting it at their sign-in address only.
  assert.deepEqual(inquiryEmailAddresses('first@example.test'), ['first@example.test']);
});

test('the thank-you page gets both addresses, chengtaimirror.com first', () => {
  const contactEmails = SALES_TEAM.map((person) => person.contactEmail);
  assert.equal(new Set(contactEmails).size, contactEmails.length);
  for (const person of SALES_TEAM) {
    assert.match(person.contactEmail, /^[a-z]+@chengtaimirror\.com$/);
    assert.match(person.signInEmail, /@cnjxctm\.com$/);
    assert.deepEqual(
      parseInquirySalesContact({ name: 'Sales', email: person.contactEmail, otherEmail: person.signInEmail }),
      { name: 'Sales', email: person.contactEmail, otherEmail: person.signInEmail },
    );
  }
});

test('Insight bylines link the chengtaimirror.com address', () => {
  assert.equal(authorEmail('Carrie Liu'), 'carrie@chengtaimirror.com');
  assert.equal(authorEmail('Carrie'), 'carrie@chengtaimirror.com');
  assert.equal(authorEmail('Isla Zhang '), 'isla@chengtaimirror.com');
  assert.equal(authorEmail('  betty   LI'), 'betty@chengtaimirror.com');
  for (const desk of ['Studio Notes', 'On the Floor', 'Buyer’s Desk', '', null, undefined]) {
    assert.equal(authorEmail(desk), null);
  }
});
