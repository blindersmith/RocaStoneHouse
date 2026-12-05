// Booked dates, loaded from the booking API: whatever the owner has marked
// "booked" on the admin page. Starts empty (every future date open) and fills
// in a moment after the page loads.
import { useSyncExternalStore } from 'react';
import type { SlotId } from './pricing';

// The venue's booked time blocks, by date. A full-day booking blocks every
// slot. `let` exports are live: booking.ts always sees the latest list.
export let bookedVenue: Record<string, SlotId[]> = {};

let version = 0;
const listeners = new Set<() => void>();

export const API = '/api/stonehouse';

/** Fetches booked dates. Safe to call again (e.g. after the owner marks one). */
export async function loadAvailability(): Promise<void> {
  try {
    const res = await fetch(`${API}/availability`, { cache: 'no-store' });
    if (!res.ok) return;
    const data = (await res.json()) as { venue?: Record<string, SlotId[]> };
    bookedVenue = data.venue && typeof data.venue === 'object' ? data.venue : {};
    version++;
    listeners.forEach((l) => l());
  } catch {
    // offline: the calendars stay as they were
  }
}

/** Re-renders whoever calls it when booked dates arrive. */
export function useAvailability(): number {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => version,
    () => version,
  );
}
