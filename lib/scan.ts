// Scan a campus for people who cancel evaluations.
//
// When a user cancels an evaluation they had signed up to give, the 42 API
// records it in *their own* correction_point_historics as a negative entry
// whose reason mentions a cancellation, e.g.:
//   { reason: "Evaluator cancelled a defense", sum: -1 }
// (heavier last-minute penalties show up the same way with a larger negative
// sum). The scale_team behind it is deleted, so the only reliable signal that
// a given login is a serial canceller lives in their historic. We flag any
// entry with sum < 0 whose reason contains "cancel".

import { API_BASE, authHeaders } from "./ft42";

export interface CampusUser {
  login: string;
  displayname: string | null;
  image: string | null;
  createdAt: string; // account creation (ISO) — used to skip piscine-era cancels
}

export interface CancelEntry {
  date: string; // ISO
  sum: number; // negative
  reason: string;
}

export interface Canceller extends CampusUser {
  count: number;
  points: number; // total points lost (positive number)
  entries: CancelEntry[];
}

interface RawUser {
  login: string;
  displayname: string | null;
  image: { link: string | null } | null;
  kind: string;
  created_at: string;
}

interface RawCursusUser {
  user: RawUser;
}

interface RawHistoric {
  reason: string;
  sum: number;
  created_at: string;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * GET with retry/backoff on 429 (rate limit) and transient 403s. Honors the
 * `Retry-After` header (the 42 API returns an hourly cooldown of a few hundred
 * seconds when the budget is exhausted), capped so a single stuck request can't
 * hang the whole scan forever.
 */
async function get<T>(path: string): Promise<T> {
  const headers = await authHeaders();
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await fetch(`${API_BASE}${path}`, { headers, cache: "no-store" });
    if (res.ok) return (await res.json()) as T;
    if (res.status === 429 || res.status === 403) {
      // Wait out the full cooldown the API asks for (hourly budget resets after
      // a few hundred seconds); capped just above that so we don't skip users
      // that would succeed a moment later.
      const retryAfter = Number(res.headers.get("retry-after"));
      const wait = retryAfter > 0 ? Math.min(retryAfter * 1000 + 1000, 400_000) : 1500 * (attempt + 1);
      await sleep(wait);
      continue;
    }
    throw new Error(`${res.status} ${path}`);
  }
  throw new Error(`Gave up (rate limited): ${path}`);
}

const enc = (n: number, page: number) =>
  `page%5Bsize%5D=${n}&page%5Bnumber%5D=${page}`;

/**
 * List up to `max` cadets in the given cursus + campus, most-recently-active
 * first. Listing via the *cursus* (default 42cursus) rather than the whole
 * campus means piscine-only participants are excluded — they aren't enrolled in
 * the main cursus. Staff/test accounts (kind !== "student") are dropped too.
 */
export async function listCadets(
  campusId: number,
  cursusId: number,
  max: number,
): Promise<CampusUser[]> {
  const users: CampusUser[] = [];
  const seen = new Set<string>();
  const perPage = 100;
  for (let page = 1; users.length < max; page++) {
    const chunk = await get<RawCursusUser[]>(
      `/v2/cursus/${cursusId}/cursus_users` +
        `?filter%5Bcampus_id%5D=${campusId}&sort=-updated_at&${enc(perPage, page)}`,
    );
    for (const { user: u } of chunk) {
      if (u.kind !== "student" || seen.has(u.login)) continue;
      seen.add(u.login);
      users.push({
        login: u.login,
        displayname: u.displayname,
        image: u.image?.link ?? null,
        createdAt: u.created_at,
      });
    }
    if (chunk.length < perPage) break; // last page
  }
  return users.slice(0, max);
}

const isCancel = (reason: string) => /cancel/i.test(reason);

// Cancellations within this many days of account creation are ignored — that
// window covers la piscine, where cancelling an evaluation is meaningless.
const PISCINE_GRACE_DAYS = 40;

/**
 * Return the cancellation entries (negative point events) for one user, looking
 * back over `pages` pages of history (100 entries each). Entries older than
 * `since` (ISO date), or within the first `PISCINE_GRACE_DAYS` after
 * `accountCreatedAt`, are ignored. Empty if none.
 */
export async function fetchCancellations(
  login: string,
  pages = 1,
  since?: string,
  accountCreatedAt?: string,
): Promise<CancelEntry[]> {
  const sinceMs = since ? new Date(since).getTime() : -Infinity;
  const graceMs = accountCreatedAt
    ? new Date(accountCreatedAt).getTime() + PISCINE_GRACE_DAYS * 86_400_000
    : -Infinity;
  const cutoff = Math.max(sinceMs, graceMs);
  const hits: CancelEntry[] = [];
  for (let page = 1; page <= pages; page++) {
    // sort=-id → newest entries first, so recent cancellations land on page 1
    // (the default order is oldest-first, which hid recent cancels for users
    // with 100+ history entries).
    const chunk = await get<RawHistoric[]>(
      `/v2/users/${encodeURIComponent(login)}/correction_point_historics` +
        `?sort=-id&${enc(100, page)}`,
    );
    for (const h of chunk) {
      if (h.sum < 0 && isCancel(h.reason) && new Date(h.created_at).getTime() >= cutoff) {
        hits.push({ date: h.created_at, sum: h.sum, reason: h.reason });
      }
    }
    if (chunk.length < 100) break; // no more history
  }
  return hits;
}
