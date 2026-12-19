"use client";

import { useState } from "react";

/** Sends the arrival packet for one reservation, once the money is in hand. */
export default function WelcomeButton({
  code,
  adminKey,
  sentAt,
  hasEmail,
}: {
  code: string;
  adminKey: string;
  sentAt?: string;
  hasEmail: boolean;
}) {
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">(
    sentAt ? "sent" : "idle",
  );
  const [msg, setMsg] = useState<string>(
    sentAt ? new Date(sentAt).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "",
  );

  if (!hasEmail) {
    return <span className="text-xs text-muted">no email</span>;
  }

  async function send() {
    const resend = state === "sent";
    if (resend && !confirm(`Send the packet to ${code} again?`)) return;
    setState("sending");
    try {
      const res = await fetch("/api/admin/welcome", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: adminKey, code }),
      });
      const data = await res.json();
      if (!res.ok) {
        setState("error");
        setMsg(data.error || `Failed (${res.status})`);
        return;
      }
      setState("sent");
      setMsg(
        data.missing?.length
          ? `sent — but ${data.missing.join(", ")} unset`
          : "sent just now",
      );
    } catch (e) {
      setState("error");
      setMsg((e as Error).message);
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <button
        onClick={send}
        disabled={state === "sending"}
        className={`rounded border-2 px-3 py-1.5 text-xs font-bold uppercase tracking-wider transition ${
          state === "sent"
            ? "border-line text-muted hover:border-red hover:text-red"
            : "border-red text-red hover:bg-red hover:text-white"
        } disabled:opacity-50`}
      >
        {state === "sending" ? "Sending…" : state === "sent" ? "Re-send" : "Send packet"}
      </button>
      {msg ? (
        <span className={`text-[11px] ${state === "error" ? "text-red" : "text-muted"}`}>
          {msg}
        </span>
      ) : null}
    </div>
  );
}
