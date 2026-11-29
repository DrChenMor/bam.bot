"use client";

import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useState, type FormEvent } from "react";

export function UnsubscribeForm() {
  const token = useSearchParams().get("token");
  const [state, setState] = useState<"idle" | "sending" | "done" | "sent" | "error">("idle");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");

  async function post(body: object, ok: "done" | "sent") {
    setState("sending");
    try {
      const res = await fetch("/api/unsubscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Something went wrong.");
      setState(ok);
    } catch (e) {
      setState("error");
      setMessage(e instanceof Error ? e.message : "Something went wrong.");
    }
  }

  if (state === "done") {
    return (
      <>
        <h1 className="text-5xl font-semibold tracking-[-0.04em]">Unsubscribed.</h1>
        <p className="mt-4 text-lg text-muted">No more BamBot emails. The Bamba will have to find you itself.</p>
        <p className="mt-2 font-[family-name:var(--font-hebrew)] text-lg text-muted" dir="rtl" lang="he">
          תמות! בייייי
        </p>
        <Link href="/" className="mt-8 inline-block text-accent">Back to BamBot</Link>
      </>
    );
  }

  if (state === "sent") {
    return (
      <>
        <h1 className="text-5xl font-semibold tracking-[-0.04em]">Check your inbox.</h1>
        <p className="mt-4 text-lg text-muted">If that address is subscribed, we just sent it a one-click unsubscribe link.</p>
      </>
    );
  }

  if (token && state !== "error") {
    return (
      <>
        <h1 className="text-5xl font-semibold tracking-[-0.04em]">Leaving so soon?</h1>
        <p className="mt-4 text-lg text-muted">You&apos;ll stop getting all BamBot emails. You can sign up again any time.</p>
        <button
          type="button"
          disabled={state === "sending"}
          onClick={() => post({ token }, "done")}
          className="mt-8 rounded-full bg-accent px-8 py-3 text-[17px] font-medium text-accent-ink transition-transform active:scale-[0.98] disabled:opacity-60"
        >
          {state === "sending" ? "Unsubscribing..." : "Unsubscribe"}
        </button>
        <Link href="/#alerts" className="mt-4 block text-accent">Change what I get instead</Link>
      </>
    );
  }

  return (
    <>
      <h1 className="text-5xl font-semibold tracking-[-0.04em]">Unsubscribe.</h1>
      <p className="mt-4 text-lg text-muted">
        {state === "error" ? message : "Enter your email and we'll send you a one-click unsubscribe link."}
      </p>
      <form
        className="mt-8 grid gap-3 text-left"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          post({ email }, "sent");
        }}
      >
        <label htmlFor="unsub-email" className="font-semibold">
          Email
        </label>
        <input
          id="unsub-email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="h-14 rounded-[14px] border border-line bg-bg px-4 text-[17px] focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/20"
        />
        <button
          type="submit"
          disabled={state === "sending"}
          className="mt-2 h-14 rounded-full bg-accent text-[17px] font-medium text-accent-ink active:scale-[0.98] disabled:opacity-60"
        >
          {state === "sending" ? "Sending..." : "Email me a link"}
        </button>
      </form>
    </>
  );
}
