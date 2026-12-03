"use client";

import type { ComponentProps } from "react";

import { useFieldError } from "@/components/action-form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { t } from "@/lib/i18n";

type FieldProps = ComponentProps<typeof Input> & {
  name: string;
  label: string;
  hint?: string;
  /** Set when a page has several fields with the same name. */
  id?: string;
};

/** Labelled text input that shows its validation error from the enclosing ActionForm. */
export function Field({ name, label, hint, required, id = name, ...props }: FieldProps) {
  const error = useFieldError(name);
  const describedBy =
    [hint ? `${id}-hint` : null, error ? `${id}-error` : null]
      .filter(Boolean)
      .join(" ") || undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>
        {label}
        {required ? null : (
          <span className="font-normal text-muted-foreground">
            ({t("common.optional")})
          </span>
        )}
      </Label>
      <Input
        id={id}
        name={name}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        {...props}
      />
      {hint ? (
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

type CheckProps = {
  name: string;
  label: string;
  value?: string;
  defaultChecked?: boolean;
  disabled?: boolean;
};

/** Checkbox with a 44px-tall touch target. */
export function CheckField({ name, label, value, defaultChecked, disabled }: CheckProps) {
  return (
    <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
      <input
        type="checkbox"
        name={name}
        value={value}
        defaultChecked={defaultChecked}
        disabled={disabled}
        className="size-5 accent-primary"
      />
      {label}
    </label>
  );
}

type SelectProps = ComponentProps<"select"> & {
  name: string;
  label: string;
  id?: string;
};

/** Labelled native select (works well on tablets) with its validation error. */
export function SelectField({
  name,
  label,
  required,
  children,
  id = name,
  ...props
}: SelectProps) {
  const error = useFieldError(name);
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>
        {label}
        {required ? null : (
          <span className="font-normal text-muted-foreground">
            ({t("common.optional")})
          </span>
        )}
      </Label>
      <select
        id={id}
        name={name}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className="h-11 w-full rounded-md border border-input bg-transparent px-3 text-base shadow-xs aria-invalid:border-destructive"
        {...props}
      >
        {children}
      </select>
      {error ? (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

type TextAreaProps = ComponentProps<"textarea"> & {
  name: string;
  label: string;
  hint?: string;
  /** Set when a page has several fields with the same name. */
  id?: string;
};

export function TextAreaField({
  name,
  label,
  hint,
  required,
  id = name,
  ...props
}: TextAreaProps) {
  const error = useFieldError(name);
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>
        {label}
        {required ? null : (
          <span className="font-normal text-muted-foreground">
            ({t("common.optional")})
          </span>
        )}
      </Label>
      <textarea
        id={id}
        name={name}
        required={required}
        rows={3}
        aria-invalid={error ? true : undefined}
        className="min-h-11 w-full rounded-md border border-input bg-transparent px-3 py-2 text-base shadow-xs aria-invalid:border-destructive"
        {...props}
      />
      {hint ? <p className="text-sm text-muted-foreground">{hint}</p> : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}
