"use client";

import {
  createContext,
  useActionState,
  useContext,
  useEffect,
  useRef,
  useTransition,
  type ReactNode,
} from "react";

import { Button } from "@/components/ui/button";
import { t, type StringKey } from "@/lib/i18n";
import { emptyFormState, type FormState } from "@/lib/validation/common";

const FormStateContext = createContext<FormState>(emptyFormState);

/** Field-level error for the enclosing ActionForm, if any. */
export function useFieldError(name: string): string | undefined {
  const key = useContext(FormStateContext).fieldErrors?.[name];
  return key ? t(key) : undefined;
}

type Props = {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  submitLabel: StringKey;
  children: ReactNode;
  submitVariant?: "default" | "outline" | "destructive" | "secondary";
  className?: string;
  /** Clear the form after a successful save (for "add another" forms). */
  resetOnSuccess?: boolean;
};

/**
 * A form bound to a server action. Shows the action's error or success
 * message and disables the button while it runs. What the user typed is kept
 * when the action reports an error, so nothing has to be entered twice.
 */
export function ActionForm({
  action,
  submitLabel,
  children,
  submitVariant = "default",
  className = "flex flex-col gap-4",
  resetOnSuccess = false,
}: Props) {
  const [state, formAction, actionPending] = useActionState(action, emptyFormState);
  const [transitionPending, startTransition] = useTransition();
  const pending = actionPending || transitionPending;
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (
      resetOnSuccess &&
      state !== emptyFormState &&
      !state.error &&
      !state.fieldErrors
    ) {
      formRef.current?.reset();
    }
  }, [resetOnSuccess, state]);

  return (
    <FormStateContext.Provider value={state}>
      <form
        ref={formRef}
        action={formAction}
        // Submitting by hand stops React from clearing the fields afterwards.
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          startTransition(() => formAction(data));
        }}
        className={className}
        noValidate
      >
        {children}
        {state.error ? (
          <div role="alert" className="text-sm text-destructive">
            <p className="font-medium">{t(state.error)}</p>
            {state.detail ? (
              <p className="mt-2 whitespace-pre-wrap" data-testid="form-error-detail">
                {state.detail}
              </p>
            ) : null}
          </div>
        ) : null}
        {state.success ? (
          <div
            role="status"
            className="rounded-md bg-accent p-3 text-sm text-accent-foreground"
          >
            <p className="font-medium">{t(state.success)}</p>
            {state.detail ? (
              <p
                className="mt-2 font-mono text-xs break-all select-all"
                data-testid="form-detail"
              >
                {state.detail}
              </p>
            ) : null}
          </div>
        ) : null}
        <div>
          <Button type="submit" variant={submitVariant} disabled={pending}>
            {pending ? t("common.saving") : t(submitLabel)}
          </Button>
        </div>
      </form>
    </FormStateContext.Provider>
  );
}
