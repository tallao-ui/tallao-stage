// Progress kept in this browser only (localStorage), never sent anywhere. A page that blocks
// storage (private mode, a sandboxed frame) just forgets: every call is safe to make.
const PREFIX = "tallao-stage:";

export interface LessonProgress {
  /** quiz answers: question index → chosen option */
  answers?: Record<number, number>;
  /** furthest second watched */
  watched?: number;
  /** marked done by the reader or by finishing the quiz */
  done?: boolean;
  updated?: number;
}

export function readProgress(key: string): LessonProgress {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    const v: unknown = raw ? JSON.parse(raw) : {};
    return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as LessonProgress) : {};
  } catch {
    return {};
  }
}

export function writeProgress(key: string, patch: LessonProgress): LessonProgress {
  const next = { ...readProgress(key), ...patch, updated: Date.now() };
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(next));
  } catch {
    /* storage blocked or full: keep going without it */
  }
  return next;
}

/** Every lesson this browser has progress for, by key. */
export function allProgress(): Record<string, LessonProgress> {
  const out: Record<string, LessonProgress> = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(PREFIX)) out[k.slice(PREFIX.length)] = readProgress(k.slice(PREFIX.length));
    }
  } catch {
    /* no storage */
  }
  return out;
}

export function clearProgress(key?: string) {
  try {
    if (key) localStorage.removeItem(PREFIX + key);
    else for (const k of Object.keys(allProgress())) localStorage.removeItem(PREFIX + k);
  } catch {
    /* no storage */
  }
}
