import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth';
import { withDbRetryFast } from '@/lib/db';
import { normalizeJobTitle } from '@/lib/job-title';
import { getJobTitle, saveJobTitle } from '@/lib/user-profiles';

// The signed-in employee's own profile (CMS: My profile). For now that's the
// job title the inquiry thank-you page shows under their name. The account
// always comes from the session, so nobody can change someone else's.

const profileSchema = z.object({
  jobTitle: z.string().max(500).nullable(),
}).strict();

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  }

  try {
    const jobTitle = await withDbRetryFast(() => getJobTitle(session.userId));
    return NextResponse.json({ jobTitle });
  } catch (error) {
    console.error('[profile] Loading the job title failed:', error);
    return NextResponse.json({ error: 'Failed to load profile' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  }

  const parsed = profileSchema.safeParse(await request.json().catch(() => null));
  const jobTitle = parsed.success ? normalizeJobTitle(parsed.data.jobTitle) : undefined;
  if (jobTitle === undefined) {
    return NextResponse.json({ error: 'Invalid job title' }, { status: 400 });
  }

  try {
    await saveJobTitle(session.userId, jobTitle);
  } catch (error) {
    console.error('[profile] Saving the job title failed:', error);
    return NextResponse.json({ error: 'Failed to save profile' }, { status: 500 });
  }
  return NextResponse.json({ jobTitle });
}
