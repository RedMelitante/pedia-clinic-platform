/* eslint-disable no-console -- the only file allowed to write to the console */

/**
 * The only logger in the app (CLAUDE.md rule 5: no patient data in logs).
 *
 * Context values may only be IDs, counts, booleans and short machine codes.
 * Never pass names, birthdays, phone numbers, diagnoses, notes or free text.
 * Error objects are reduced to their name so messages carrying data never leak.
 */
type LogValue = string | number | boolean | null | undefined;
export type LogContext = Record<string, LogValue>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CODE = /^[a-z0-9_.:-]{1,64}$/i;

/** Strings are kept only if they look like an ID or a short machine code. */
export function sanitizeContext(context: LogContext): LogContext {
  const safe: LogContext = {};
  for (const [key, value] of Object.entries(context)) {
    if (typeof value === "string") {
      safe[key] = UUID.test(value) || CODE.test(value) ? value : "[redacted]";
    } else {
      safe[key] = value;
    }
  }
  return safe;
}

function write(
  level: "info" | "warn" | "error",
  event: string,
  context: LogContext = {},
) {
  const line = JSON.stringify({
    level,
    event,
    at: new Date().toISOString(),
    ...sanitizeContext(context),
  });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.info(line);
}

export const log = {
  info: (event: string, context?: LogContext) => write("info", event, context),
  warn: (event: string, context?: LogContext) => write("warn", event, context),
  error: (event: string, error: unknown, context?: LogContext) =>
    write("error", event, {
      ...context,
      errorName: error instanceof Error ? error.name : "UnknownError",
    }),
};
