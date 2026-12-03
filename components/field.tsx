"use client";

import type { ComponentProps } from "react";

import { useFieldError } from "@/components/action-form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { t } from "@/lib/i18n";

type FieldProps = Omit<ComponentProps<typeof Input>, "id"> & {
  name: string;
  label: string;
  hint?: string;
};

/** Labelled text input that shows its validation error from the enclosing ActionForm. */
export function Field({ name, label, hint, required, ...props }: FieldProps) {
  const error = useFieldError(name);
  const describedBy =
    [hint ? `${name}-hint` : null, error ? `${name}-error` : null]
      .filter(Boolean)
      .join(" ") || undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={name}>
        {label}
        {required ? null : (
          <span className="font-normal text-muted-foreground">
            ({t("common.optional")})
          </span>
        )}
      </Label>
      <Input
        id={name}
        name={name}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        {...props}
      />
      {hint ? (
        <p id={`${name}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${name}-error`} className="text-sm text-destructive">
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
