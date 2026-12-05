// Local development and QA: bookings in one JSON file, written whole, calls
// chained so two requests at once can't lose a write.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { Booking, BookingStore } from './bookings';

export function createFileStore(file: string): BookingStore {
  let queue: Promise<unknown> = Promise.resolve();
  const run = <T>(job: () => Promise<T>): Promise<T> => {
    const next = queue.then(job, job);
    queue = next.catch(() => {});
    return next;
  };
  const load = async (): Promise<Record<string, Booking>> => {
    try {
      return JSON.parse(await readFile(file, 'utf8'));
    } catch {
      return {};
    }
  };
  return {
    all: () => run(async () => Object.values(await load())),
    get: (ref) => run(async () => (await load())[ref] ?? null),
    put: (b) =>
      run(async () => {
        const data = await load();
        data[b.ref] = b;
        await mkdir(dirname(file), { recursive: true });
        const tmp = file + '.tmp';
        await writeFile(tmp, JSON.stringify(data, null, 2));
        await rename(tmp, file);
      }),
    remove: (ref) =>
      run(async () => {
        const data = await load();
        delete data[ref];
        const tmp = file + '.tmp';
        await writeFile(tmp, JSON.stringify(data, null, 2));
        await rename(tmp, file);
      }),
  };
}
