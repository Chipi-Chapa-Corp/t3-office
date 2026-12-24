import type { Parcel } from "./parcel.ts";

const SHELF = "world";

export async function takeFromShelf<T>(label: string): Promise<Parcel<T> | null> {
  try {
    const shelf = await caches.open(SHELF);
    const kept = await shelf.match(label);
    return kept ? await kept.arrayBuffer() : null;
  } catch {
    return null;
  }
}

export async function putOnShelf(label: string, parcel: Parcel<unknown>): Promise<void> {
  const kept = new Response(parcel);
  const [edition] = label.split("?");
  const shelf = await caches.open(SHELF);
  for (const { url } of await shelf.keys()) if (!url.startsWith(`${edition}?`)) await shelf.delete(url);
  await shelf.put(label, kept);
}
