// 42 API client (Client Credentials Flow) with in-memory token caching.

export const API_BASE = "https://api.intra.42.fr";

let cachedToken: { value: string; expiresAt: number } | null = null;

async function getToken(): Promise<string> {
  const now = Date.now();
  if (cachedToken && cachedToken.expiresAt > now + 60_000) {
    return cachedToken.value;
  }

  const uid = process.env.FT_UID;
  const secret = process.env.FT_SECRET;
  if (!uid || !secret) {
    throw new Error(
      "Missing FT_UID / FT_SECRET. Create .env.local with your 42 app credentials.",
    );
  }

  const res = await fetch(`${API_BASE}/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: uid,
      client_secret: secret,
    }),
    // Never cache the token request at the fetch layer.
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`Token request failed: ${res.status} ${await res.text()}`);
  }

  const json = (await res.json()) as {
    access_token: string;
    expires_in: number;
  };

  cachedToken = {
    value: json.access_token,
    expiresAt: now + json.expires_in * 1000,
  };
  return cachedToken.value;
}

/**
 * A single evaluation record (scale_team) where the target user is the corrector.
 * Only the fields we actually use are typed.
 */
export interface ScaleTeam {
  id: number;
  comment: string | null;
  created_at: string;
  begin_at: string | null;
  filled_at: string | null;
  final_mark: number | null;
  flag: { name: string; positive: boolean } | null;
  correcteds: { login: string }[] | null;
  feedbacks: { rating: number; comment: string | null }[] | null;
  team: {
    name: string;
    project_id: number;
    project_gitlab_path: string | null;
  } | null;
}

// The 42 API rejects requests from some default library User-Agents (e.g. it
// 403s bare `python-urllib`), so we always send an explicit one.
const USER_AGENT = "eval-analyzer";

export async function authHeaders(): Promise<HeadersInit> {
  const token = await getToken();
  return { Authorization: `Bearer ${token}`, "User-Agent": USER_AGENT };
}

async function apiGet<T>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: await authHeaders(),
    cache: "no-store",
  });
  if (res.status === 404) {
    throw new ApiError("USER_NOT_FOUND", `Not found: ${path}`);
  }
  if (res.status === 429) {
    throw new ApiError("RATE_LIMITED", "42 API rate limit hit, try again shortly.");
  }
  if (!res.ok) {
    throw new ApiError("API_ERROR", `${res.status}: ${await res.text()}`);
  }
  return (await res.json()) as T;
}

export class ApiError extends Error {
  code: "USER_NOT_FOUND" | "RATE_LIMITED" | "API_ERROR";
  constructor(code: ApiError["code"], message: string) {
    super(message);
    this.code = code;
  }
}

/**
 * Fetch up to `maxPages` pages (100 each) of evaluations the user gave as a corrector.
 * Ordered by most recent first.
 */
export async function fetchEvaluations(
  login: string,
  maxPages = 4,
): Promise<ScaleTeam[]> {
  const all: ScaleTeam[] = [];
  for (let page = 1; page <= maxPages; page++) {
    const chunk = await apiGet<ScaleTeam[]>(
      `/v2/users/${encodeURIComponent(login)}/scale_teams/as_corrector` +
        `?page[size]=100&page[number]=${page}&sort=-begin_at`,
    );
    all.push(...chunk);
    if (chunk.length < 100) break; // last page
  }
  return all;
}
