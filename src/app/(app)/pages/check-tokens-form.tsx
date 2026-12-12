"use client";

import { useActionState } from "react";
import { createPortal } from "react-dom";
import { checkTokensAction } from "./actions";
import type { TokenCheckState } from "@/lib/meta/token-health";

type CheckAction = (prev: TokenCheckState, formData: FormData) => Promise<TokenCheckState>;

/**
 * "টোকেন যাচাই করুন" button: shows a pending state while Facebook is queried,
 * blocks double-submits, and shows the result of every run (not a stale ?checked=1 notice)
 * in the page's #check-tokens-result element. The admin panel passes its own action.
 */
export function CheckTokensForm({ check = checkTokensAction }: { check?: CheckAction }) {
  const [state, action, pending] = useActionState<TokenCheckState, FormData>(check, null);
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
