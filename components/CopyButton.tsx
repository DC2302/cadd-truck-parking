"use client";

import { useState } from "react";

/** Copy a contact list to the clipboard, with a moment of confirmation. */
export default function CopyButton({
  value,
  label,
  count,
}: {
  value: string;
  label: string;
  count: number;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      return; // clipboard blocked; the textarea below is still selectable
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <button
      type="button"
      onClick={copy}
      disabled={!count}
      aria-live="polite"
      className="rounded-lg border-2 border-line px-4 py-2 text-xs font-bold uppercase tracking-widest text-ink hover:border-red hover:text-red disabled:cursor-not-allowed disabled:opacity-40"
    >
      {copied ? "Copied" : `${label} (${count})`}
    </button>
  );
}
