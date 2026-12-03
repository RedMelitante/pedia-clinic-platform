import { PH_MOBILE, type MessagingProvider, type SendResult } from "./provider.ts";

/**
 * Semaphore (semaphore.co), a Philippine SMS company.
 * API: POST https://api.semaphore.co/api/v4/messages, form-encoded, with
 * `apikey`, `number`, `message` and an optional `sendername`. A success is a
 * JSON array with one object per message (`message_id`, `status`, ...).
 * Checked against https://api.semaphore.co/docs on 2026-12-03.
 *
 * Note from their docs: a message that starts with the word "TEST" is
 * silently dropped, so reminder wording must not start that way.
 */
export const SEMAPHORE_URL = "https://api.semaphore.co/api/v4/messages";

type Fetch = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string },
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export function createSemaphoreProvider(options: {
  apiKey: string;
  senderName?: string;
  fetch?: Fetch;
}): MessagingProvider {
  const doFetch: Fetch = options.fetch ?? ((url, init) => fetch(url, init));
  return {
    name: "semaphore",
    async send({ to, body }): Promise<SendResult> {
      if (!PH_MOBILE.test(to)) return { ok: false, code: "bad_number" };
      if (body.trim() === "") return { ok: false, code: "empty_body" };
      if (/^test\b/i.test(body.trim())) return { ok: false, code: "starts_with_test" };

      const form = new URLSearchParams({
        apikey: options.apiKey,
        // Semaphore takes 639XXXXXXXXX without the plus sign.
        number: to.slice(1),
        message: body,
      });
      if (options.senderName) form.set("sendername", options.senderName);

      let response: Awaited<ReturnType<Fetch>>;
      try {
        response = await doFetch(SEMAPHORE_URL, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: form.toString(),
        });
      } catch {
        return { ok: false, code: "network_error" };
      }
      if (!response.ok) return { ok: false, code: `http_${response.status}` };

      let payload: unknown;
      try {
        payload = await response.json();
      } catch {
        return { ok: false, code: "bad_response" };
      }
      const first: unknown = Array.isArray(payload) ? payload[0] : undefined;
      if (typeof first !== "object" || first === null)
        return { ok: false, code: "bad_response" };
      const { message_id: messageId, status } = first as {
        message_id?: unknown;
        status?: unknown;
      };
      const state = typeof status === "string" ? status.toLowerCase() : "";
      if (state === "failed" || state === "refunded")
        return { ok: false, code: `provider_${state}` };
      return {
        ok: true,
        id:
          typeof messageId === "number" || typeof messageId === "string"
            ? String(messageId)
            : null,
        status: state === "sent" ? "sent" : "queued",
      };
    },
  };
}
