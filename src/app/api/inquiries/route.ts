import { after, NextRequest, NextResponse } from 'next/server';
import { getDb, withDbRetryFast } from '@/lib/db';
import { inquiries } from '@/lib/db/schema';
import { desc } from 'drizzle-orm';
import { getSession } from '@/lib/auth';
import { z } from 'zod';
import {
  claimInquiryRecipient,
  distributeInquiry,
  isInquiryEmailConfigured,
  type InquiryRecipient,
} from '@/lib/inquiry-distribution';
import { parseInquirySalesContact } from '@/lib/inquiry-sales-contact';
import { findSalesPerson } from '@/lib/sales-team';
import { getJobTitle } from '@/lib/user-profiles';
import { settleWithin } from '@/lib/utils';

// How long the customer's reply may wait for the salesperson pick.
const RECIPIENT_PICK_TIME_LIMIT_MS = 3000;
// Of that, how long it may wait for their job title after the pick.
const JOB_TITLE_TIME_LIMIT_MS = 1000;

const inquirySchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().email(),
  phone: z.string().trim().max(30).optional(),
  company: z.string().trim().max(200).optional(),
  country: z.string().trim().max(100).optional(),
  productInterest: z.string().trim().max(200).optional(),
  message: z.string().trim().min(1).max(5000),
  // Honeypot. Trimmed so a browser autofilling whitespace into the hidden
  // field cannot get a real customer's inquiry silently discarded.
  website: z.string().trim().max(200).optional(),
});

export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  }

  const db = getDb();
  const allInquiries = await withDbRetryFast(() =>
    db.select().from(inquiries).orderBy(desc(inquiries.createdAt)),
  );
  return NextResponse.json(allInquiries);
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = inquirySchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid input' }, { status: 400 });
    }

    const data = parsed.data;

    // Honeypot submissions receive a normal success response so basic bots do
    // not learn how to bypass the trap, but nothing is stored or emailed.
    if (data.website) {
      return NextResponse.json({ message: 'Inquiry submitted successfully' }, { status: 201 });
    }

    const db = getDb();

    const [createdInquiry] = await db
      .insert(inquiries)
      .values({
        name: data.name,
        email: data.email,
        phone: data.phone || null,
        company: data.company || null,
        country: data.country || null,
        productInterest: data.productInterest || null,
        message: data.message,
      })
      .returning();

    // Pick the salesperson now, so the thank-you page can tell the customer who
    // has their inquiry. The email still goes out after the response, to the
    // same pick. undefined = no pick (email off) or a failed one, which the
    // email step retries.
    const recipientPick: Promise<InquiryRecipient | null | undefined> = isInquiryEmailConfigured()
      ? claimInquiryRecipient(createdInquiry.id).catch((error) => {
          console.error(
            `[inquiry-distribution] Inquiry ${createdInquiry.id} recipient lookup failed:`,
            error,
          );
          return undefined;
        })
      : Promise.resolve(undefined);
    // The thank-you page also shows the salesperson's job title (CMS: My
    // profile). It is looked up after the pick and apart from it: a failed or
    // slow lookup costs only the title, and the email waits for the pick alone.
    const contactPick = recipientPick.then(async (recipient) => {
      const salesPerson = findSalesPerson(recipient?.email);
      const jobTitle = recipient && salesPerson
        ? await settleWithin(
            getJobTitle(recipient.id).catch((error) => {
              console.error(
                `[inquiry-distribution] Inquiry ${createdInquiry.id} job title lookup failed:`,
                error,
              );
              return null;
            }),
            JOB_TITLE_TIME_LIMIT_MS,
          )
        : null;
      return { recipient, salesPerson, jobTitle };
    });
    // The pick normally takes milliseconds. If it is ever slow, reply anyway:
    // the customer must reach the thank-you page (the Ads lead conversion),
    // which then shows its general line instead of a name.
    const picked = await settleWithin(contactPick, RECIPIENT_PICK_TIME_LIMIT_MS, () => {
      console.warn(
        `[inquiry-distribution] Inquiry ${createdInquiry.id}: slow recipient lookup, replying without a name`,
      );
    });

    after(async () => {
      try {
        const distribution = await distributeInquiry(
          createdInquiry,
          request.nextUrl.origin,
          await recipientPick,
        );
        if (distribution.status === 'skipped') {
          console.warn(
            `[inquiry-distribution] Inquiry ${createdInquiry.id} skipped: ${distribution.reason}`,
          );
        }
      } catch (error) {
        // The inquiry is already safely stored. Do not show a submission failure
        // to the customer just because the notification provider is unavailable.
        console.error(`[inquiry-distribution] Inquiry ${createdInquiry.id} delivery failed:`, error);
      }
    });

    // Only the customer who just sent the form gets this: the thank-you page
    // names the salesperson, with their job title and both their addresses,
    // chengtaimirror.com first. Someone not on the sales team list isn't named
    // (the page shows its general line), so a personal sign-in address is never
    // shown.
    const salesContact = picked?.recipient && picked.salesPerson
      ? parseInquirySalesContact({
          name: picked.recipient.fullName,
          title: picked.jobTitle,
          email: picked.salesPerson.contactEmail,
          otherEmail: picked.salesPerson.signInEmail,
        })
      : null;

    return NextResponse.json(
      { message: 'Inquiry submitted successfully', salesContact },
      { status: 201 },
    );
  } catch (error) {
    console.error('Inquiry submission error:', error);
    return NextResponse.json({ error: 'Failed to submit inquiry' }, { status: 500 });
  }
}
