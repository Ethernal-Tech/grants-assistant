"use client";

import { useState } from "react";

export function CopyButton({ text }: { text: string }) {
  const [message, setMessage] = useState("");
  return (
    <>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setMessage("Copied");
          } catch {
            setMessage("Your browser did not allow it. Use the download instead.");
          }
        }}
        className="btn"
      >
        Copy
      </button>
      <span role="status">{message}</span>
    </>
  );
}
