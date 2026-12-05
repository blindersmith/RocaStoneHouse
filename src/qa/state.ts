import { useSyncExternalStore } from 'react';

// The in-browser site check's shared state. Kept tiny and separate from the
// runner so the app can ask "is a check running?" (to dry-run booking
// requests and hold off update reloads) without loading the runner.

export interface Entry {
  group: string;
  name: string;
  ok: boolean;
  detail?: string;
  ms: number;
}

export interface QAState {
  phase: 'idle' | 'running' | 'done';
  total: number;
  done: number;
  current: string;
  entries: Entry[];
  startedAt: number;
  finishedAt: number;
  width: number;
  stopped: boolean;
  /** Set during the screen-size pass: what the preview frame is showing */
  preview: { src: string; width: number } | null;
}

const initial: QAState = { phase: 'idle', total: 0, done: 0, current: '', entries: [], startedAt: 0, finishedAt: 0, width: 0, stopped: false, preview: null };

let state = initial;
const listeners = new Set<() => void>();

export const qa = {
  /** True while a check runs: booking requests become dry runs. */
  get active() {
    return state.phase === 'running';
  },
  get: () => state,
  set(patch: Partial<QAState>) {
    state = { ...state, ...patch };
    listeners.forEach((l) => l());
  },
  reset() {
    state = initial;
    listeners.forEach((l) => l());
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};

export function useQA(): QAState {
  return useSyncExternalStore(qa.subscribe, qa.get, qa.get);
}

// Development only: lets a test render the report without a full run.
if (import.meta.env.DEV && typeof window !== 'undefined') (window as unknown as { __qa: typeof qa }).__qa = qa;
