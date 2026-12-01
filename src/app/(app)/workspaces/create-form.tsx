"use client";

import { useActionState } from "react";
import { createWorkspaceAction, type CreateWorkspaceState } from "./actions";
import { Icon } from "@/components/icons";

export function CreateWorkspaceForm({ autoFocus }: { autoFocus?: boolean }) {
  const [state, action, pending] = useActionState<CreateWorkspaceState, FormData>(createWorkspaceAction, null);
  return (
    <form action={action} className="flex flex-col gap-3 sm:flex-row sm:items-start">
      <div className="flex-1">
        <label htmlFor="ws-name" className="sr-only">
          ওয়ার্কস্পেসের নাম
        </label>
        <input
          id="ws-name"
          name="name"
          required
          maxLength={60}
          autoFocus={autoFocus}
          placeholder="যেমন: Dhaka Fashion House"
          className="form-field"
          aria-invalid={state ? true : undefined}
          aria-describedby={state ? "ws-name-error" : undefined}
        />
        {state && (
          <p id="ws-name-error" className="mt-1.5 text-xs text-danger" role="alert">
            {state.message}
          </p>
        )}
      </div>
      <button type="submit" className="btn-primary rounded-xl py-3" disabled={pending}>
        <Icon name="plus" className="h-4 w-4" /> {pending ? "তৈরি হচ্ছে…" : "তৈরি করুন"}
      </button>
    </form>
  );
}
