import { AuthError, getAccessToken } from "@/lib/auth";
import { API_URL } from "@/lib/config";

export type SessionSummary = { session_id: string; title: string; updated_at: number };
export type TranscriptMessage = { role: "user" | "assistant"; content: string; stopped: boolean };
export type SpecCard = { spec_id: string; title: string; owner: string | null; status: string };

/** fetch() against the API as the signed-in user; a missing or refused token is an AuthError. */
export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const token = await getAccessToken();
  if (!token) throw new AuthError("Chưa đăng nhập");
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { ...init.headers, Authorization: `Bearer ${token}` },
  });
  if (response.status === 401) throw new AuthError("Phiên đăng nhập đã hết hạn");
  return response;
}

/** The API's error message: {"message"} from its handlers, {"detail"} from FastAPI's validation. */
export async function errorMessage(response: Response): Promise<string> {
  try {
    const body = await response.json();
    return body.message ?? body.detail?.[0]?.msg ?? body.detail ?? `HTTP ${response.status}`;
  } catch {
    return `HTTP ${response.status}`;
  }
}

async function json<T>(response: Response): Promise<T> {
  if (!response.ok) throw new Error(await errorMessage(response));
  return (await response.json()) as T;
}

const sessionPath = (id: string) => `/api/v1/chat/sessions/${encodeURIComponent(id)}`;

export async function listSessions(): Promise<SessionSummary[]> {
  return (await json<{ sessions: SessionSummary[] }>(await apiFetch("/api/v1/chat/sessions"))).sessions;
}

export async function getTranscript(id: string): Promise<TranscriptMessage[]> {
  return (await json<{ messages: TranscriptMessage[] }>(await apiFetch(`${sessionPath(id)}/transcript`))).messages;
}

export async function deleteSession(id: string): Promise<void> {
  const response = await apiFetch(sessionPath(id), { method: "DELETE" });
  if (!response.ok) throw new Error(await errorMessage(response));
}

const specCards = new Map<string, Promise<SpecCard>>();

/** A spec's card for a citation badge (issue 3.4), fetched once per page; a failed fetch is retried next time. */
export function getSpecCard(specId: string): Promise<SpecCard> {
  let card = specCards.get(specId);
  if (!card) {
    card = apiFetch(`/api/v1/specs/${encodeURIComponent(specId)}`).then((r) => json<SpecCard>(r));
    card.catch(() => specCards.delete(specId));
    specCards.set(specId, card);
  }
  return card;
}
