import { en, type Dictionary } from "./en";

type Leaves<T, Prefix extends string = ""> = {
  [K in keyof T & string]: T[K] extends string
    ? `${Prefix}${K}`
    : Leaves<T[K], `${Prefix}${K}.`>;
}[keyof T & string];

export type StringKey = Leaves<Dictionary>;

const dictionary: Dictionary = en;

/**
 * Look up a user-facing string by its dotted key and fill `{placeholders}`.
 * Unknown keys are a compile error; a missing placeholder value is left as-is.
 */
export function t(key: StringKey, values?: Record<string, string | number>): string {
  let node: unknown = dictionary;
  for (const part of key.split(".")) {
    node = (node as Record<string, unknown>)[part];
  }
  return interpolate(typeof node === "string" ? node : key, values);
}

/** Replace `{name}` placeholders; a placeholder without a value is left as-is. */
export function interpolate(
  template: string,
  values?: Record<string, string | number>,
): string {
  if (!values) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.hasOwn(values, name) ? String(values[name]) : match,
  );
}
