/**
 * The one interface the reminder job uses to send a text message
 * (docs/ARCHITECTURE.md §8). Semaphore is the first implementation; Viber
 * or another SMS company can be added without touching the job.
 *
 * This folder is also loaded by the Supabase Edge Function, so files here
 * use only relative imports with a `.ts` ending and no Node-only modules.
 */
export type SendRequest = {
  /** Philippine mobile number in +639XXXXXXXXX form. */
  to: string;
  body: string;
};

export type SendResult =
  | { ok: true; id: string | null; status: "queued" | "sent" }
  /** `code` is a short machine code. It never contains the message or the number. */
  | { ok: false; code: string };

export type MessagingProvider = {
  name: string;
  send(request: SendRequest): Promise<SendResult>;
};

export const PH_MOBILE = /^\+639\d{9}$/;
