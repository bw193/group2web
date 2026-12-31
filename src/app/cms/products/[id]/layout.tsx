import type { ReactNode } from 'react';

// The edit page is the same for every product and loads the product in the
// browser, so serve it ready-made. Otherwise each click on a product waits for
// the server to build the page first.
export const dynamic = 'force-static';

export default function ProductEditLayout({ children }: { children: ReactNode }) {
  return children;
}
