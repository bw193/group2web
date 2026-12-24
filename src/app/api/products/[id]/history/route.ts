import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, lt } from 'drizzle-orm';
import { getSession } from '@/lib/auth';
import { getDb, withDbRetryFast } from '@/lib/db';
import { productChanges, products, users } from '@/lib/db/schema';
import { accountLabel } from '@/lib/product-history';

const PAGE_SIZE = 20;

/**
 * One product's edit history, newest first, for the CMS. Pass `before` with the
 * oldest id already shown to get the page after it. Admins only.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const productId = parseInt((await params).id, 10);
  const before = parseInt(new URL(request.url).searchParams.get('before') || '', 10);
  if (Number.isNaN(productId)) {
    return NextResponse.json({ error: 'Product not found' }, { status: 404 });
  }

  const db = getDb();
  const rows = await withDbRetryFast(() =>
    db
      .select({
        id: productChanges.id,
        action: productChanges.action,
        source: productChanges.source,
        editorName: productChanges.editorName,
        changedAt: productChanges.changedAt,
        changes: productChanges.changes,
      })
      .from(productChanges)
      .where(and(
        eq(productChanges.productId, productId),
        Number.isNaN(before) ? undefined : lt(productChanges.id, before),
      ))
      .orderBy(desc(productChanges.id))
      .limit(PAGE_SIZE + 1),
  );
  // Products older than the history still know who created them.
  const [product] = await withDbRetryFast(() =>
    db
      .select({ createdAt: products.createdAt, fullName: users.fullName, username: users.username })
      .from(products)
      .innerJoin(users, eq(users.id, products.createdBy))
      .where(eq(products.id, productId))
      .limit(1),
  );

  return NextResponse.json({
    entries: rows.slice(0, PAGE_SIZE),
    hasMore: rows.length > PAGE_SIZE,
    created: product
      ? { by: accountLabel(product), at: new Date(`${product.createdAt.replace(' ', 'T')}Z`) }
      : null,
  });
}
