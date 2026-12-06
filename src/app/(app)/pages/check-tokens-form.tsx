"use client";

import { useActionState } from "react";
import { createPortal } from "react-dom";
import { checkTokensAction, type CheckTokensState } from "./actions";

/**
 * "টোকেন যাচাই করুন" button: shows a pending state while Facebook is queried,
 * blocks double-submits, and shows the result of every run (not a stale ?checked=1 notice).
 */
export function CheckTokensForm() {
  const [state, action, pending] = useActionState<CheckTokensState, FormData>(checkTokensAction, null);
  // A result only exists after a click in the browser, so `document` is always available here.
  const slot = state ? document.getElementById("check-tokens-result") : null;

  const notice = state && (
    <p key={state.at} className={state.ok ? "notice-success" : "notice-error"} role="status">
      {state.message}
    </p>
  );

  return (
    <>
      <form action={action}>
        <button className="btn-ghost btn-sm" type="submit" disabled={pending} aria-busy={pending}>
          {pending ? "যাচাই হচ্ছে…" : "টোকেন যাচাই করুন"}
        </button>
      </form>
      {notice && slot && createPortal(notice, slot)}
    </>
  );
}
