import { NextResponse } from 'next/server';
import { desc } from 'drizzle-orm';
import { getSession } from '@/lib/auth';
import { getDb, withDbRetryFast } from '@/lib/db';
import { productChanges } from '@/lib/db/schema';

/** The latest change to each product, for the CMS product list. Admins only. */
export async function GET() {
  const session = await getSession();
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const db = getDb();
  const latest = await withDbRetryFast(() =>
    db
      .selectDistinctOn([productChanges.productId], {
        productId: productChanges.productId,
        source: productChanges.source,
        editorName: productChanges.editorName,
        changedAt: productChanges.changedAt,
      })
      .from(productChanges)
      .orderBy(productChanges.productId, desc(productChanges.id)),
  );

  return NextResponse.json(latest);
}
