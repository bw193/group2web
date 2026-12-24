// Lets the product list start loading a product while the mouse is on its pen,
// so the edit page can open with the product already there. An early load is
// used once and only within seconds, so the form never starts from an old copy.
const MAX_AGE_MS = 10_000;

let early: { id: string; at: number; response: Promise<Response | null> } | null = null;

const isUsable = (id: string) => early?.id === id && Date.now() - early.at < MAX_AGE_MS;

const fetchProduct = (id: string) => fetch(`/api/products/${id}?locale=en`);

export function preloadProduct(id: string) {
  if (isUsable(id)) return;
  early = { id, at: Date.now(), response: fetchProduct(id).catch(() => null) };
}

/** The product for the edit form, from the early load if that worked. */
export async function loadProduct(id: string): Promise<any> {
  const started = isUsable(id) ? early : null;
  early = null;
  const response = await started?.response;
  return (response?.ok ? response : await fetchProduct(id)).json();
}
