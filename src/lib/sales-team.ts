// The sales team's addresses for customers.
//
// Each salesperson has two mailboxes: a chengtaimirror.com address they answer
// customers from, and their cnjxctm.com company mailbox, which is also their
// CMS sign-in (users.email). An inquiry email goes to both, and the inquiry
// thank-you page shows both, the chengtaimirror.com one first. Insight bylines
// show the chengtaimirror.com one.
//
// Someone in the inquiry rotation who isn't on this list gets the email at
// their sign-in address only and isn't named on the thank-you page (it shows
// its general line), so a personal address, such as a Gmail account, never
// reaches a customer.
//
// Update this list when someone joins or leaves the team.

export interface SalesPerson {
  /** The chengtaimirror.com address they answer customers from. */
  contactEmail: string;
  /** Their cnjxctm.com company mailbox, which is also their CMS sign-in. */
  signInEmail: string;
  /** Their Insight bylines as typed in the CMS. */
  bylines: readonly string[];
}

export const SALES_TEAM: readonly SalesPerson[] = [
  {
    contactEmail: 'carrie@chengtaimirror.com',
    signInEmail: 'bolen1@cnjxctm.com',
    // "Carrie" is the byline on the English anti-fog article.
    bylines: ['Carrie Liu', 'Carrie'],
  },
  {
    contactEmail: 'betty@chengtaimirror.com',
    signInEmail: 'bolen5@cnjxctm.com',
    bylines: ['Betty Li'],
  },
  {
    contactEmail: 'isla@chengtaimirror.com',
    signInEmail: 'bolen7@cnjxctm.com',
    bylines: ['Isla Zhang'],
  },
];

const salesPersonBySignIn = new Map(
  SALES_TEAM.map((person) => [person.signInEmail.toLowerCase(), person]),
);

/** The salesperson who signs in with `signInEmail`, or null when they aren't on the list. */
export function findSalesPerson(signInEmail: string | null | undefined): SalesPerson | null {
  if (!signInEmail) return null;
  return salesPersonBySignIn.get(signInEmail.trim().toLowerCase()) ?? null;
}

/**
 * Where the inquiry email goes: both mailboxes for someone on the list,
 * chengtaimirror.com first, otherwise just the address they sign in with.
 */
export function inquiryEmailAddresses(signInEmail: string): string[] {
  const person = findSalesPerson(signInEmail);
  return person ? [person.contactEmail, signInEmail] : [signInEmail];
}
