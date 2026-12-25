/** Client for the customer assistant (ai-service, POST /api/v1/ai/assistant/chat). */

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';

/** Off unless switched on at build time; turn on ASSISTANT_ENABLED in ai-service too. */
export const ASSISTANT_ENABLED = process.env.NEXT_PUBLIC_ASSISTANT_ENABLED === 'true';

/**
 * 'ai': messages go to Anthropic. 'basic': the free helper, nothing leaves our servers.
 * Must match ASSISTANT_MODE in ai-service, because the privacy wording depends on it.
 */
export const ASSISTANT_USES_AI = process.env.NEXT_PUBLIC_ASSISTANT_MODE !== 'basic';

export type AssistantCard = {
  kind: 'stay' | 'service'; id: string; title: string; subtitle: string;
  imageUrl?: string | null; price?: string | null; rating?: number | null; ratingCount: number; href: string;
  offer?: string | null;
};

/** A next step: a link, or replies to tap (another city, a budget). */
export type AssistantAction = { kind: 'city' | 'budget' | 'link'; label: string; options: string[]; href?: string | null };

/** Part of a long answer, shown closed under its title. */
export type AssistantSection = { title: string; text: string };

export type AssistantReply = {
  conversationId: string; reply: string; cards: AssistantCard[]; humanHelp: boolean; suggestions?: string[];
  actions?: AssistantAction[]; sections?: AssistantSection[];
};

export class AssistantError extends Error {
  constructor(message: string, public readonly status: number) { super(message); }
}

export async function askAssistant(message: string, conversationId: string | null, page: string): Promise<AssistantReply> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 65_000);
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/v1/ai/assistant/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, conversationId: conversationId ?? undefined, page }),
      signal: controller.signal,
    });
    if (res.ok) return (await res.json()) as AssistantReply;
  } catch {
    throw new AssistantError('Could not reach the assistant. Check your connection and try again.', 0);
  } finally {
    clearTimeout(timer);
  }
  const body: unknown = await res.json().catch(() => null);
  const detail = (body as { detail?: unknown } | null)?.detail;
  throw new AssistantError(
    [409, 429, 503].includes(res.status) && typeof detail === 'string' ? detail : 'Something went wrong. Please try again.',
    res.status,
  );
}
