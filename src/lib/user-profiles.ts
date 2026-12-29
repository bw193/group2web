import 'server-only';

import { eq } from 'drizzle-orm';
import { getDb } from '@/lib/db';
import { userProfiles } from '@/lib/db/schema';

/** The job title an employee set in the CMS, or null for none. */
export async function getJobTitle(userId: number): Promise<string | null> {
  const db = getDb();
  const [profile] = await db
    .select({ jobTitle: userProfiles.jobTitle })
    .from(userProfiles)
    .where(eq(userProfiles.userId, userId))
    .limit(1);
  return profile?.jobTitle ?? null;
}

/** Sets (or, with null, clears) an employee's job title. */
export async function saveJobTitle(userId: number, jobTitle: string | null): Promise<void> {
  const db = getDb();
  await db
    .insert(userProfiles)
    .values({ userId, jobTitle })
    .onConflictDoUpdate({
      target: userProfiles.userId,
      set: { jobTitle, updatedAt: new Date().toISOString() },
    });
}
