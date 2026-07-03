"use client";

import { useState } from "react";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  return (
    <div className="flex h-full flex-col justify-center px-7" style={{ background: "var(--color-bg)" }}>
      <div
        className="mb-5.5 flex h-14 w-14 items-center justify-center rounded-setting"
        style={{ background: "var(--color-accent)" }}
      >
        <svg width="26" height="22" viewBox="0 0 26 22">
          <line x1="8" y1="1" x2="13" y2="6" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
          <line x1="18" y1="1" x2="13" y2="6" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
          <rect x="1" y="6" width="24" height="15" rx="3" stroke="#fff" strokeWidth="2" fill="none" />
          <line x1="9" y1="21" x2="17" y2="21" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </div>

      <h1 className="mb-6.5 text-3xl font-black" style={{ color: "var(--color-text-primary)" }}>
        TV Time(travel)
      </h1>

      <form
        className="flex flex-col"
        onSubmit={(e) => {
          e.preventDefault();
        }}
      >
        <label className="mb-3.5 flex flex-col gap-1">
          <span className="text-xs font-bold" style={{ color: "var(--color-text-secondary)" }}>
            Email
          </span>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="rounded-chip px-4 py-3.5 text-[15px] font-semibold outline-none"
            style={{ background: "var(--color-card)", color: "var(--color-text-primary)" }}
          />
        </label>

        <label className="mb-5.5 flex flex-col gap-1">
          <span className="text-xs font-bold" style={{ color: "var(--color-text-secondary)" }}>
            Password
          </span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="rounded-chip px-4 py-3.5 text-[15px] font-bold tracking-widest outline-none"
            style={{ background: "var(--color-card)", color: "var(--color-text-primary)" }}
          />
        </label>

        <button
          type="submit"
          className="rounded-full py-3.5 text-center text-[15px] font-extrabold text-white"
          style={{ background: "var(--color-accent)" }}
        >
          Sign In
        </button>
      </form>

      <button
        type="button"
        className="mt-3.5 text-center text-[13px] font-bold"
        style={{ color: "var(--color-text-secondary)" }}
      >
        Forgot password?
      </button>
    </div>
  );
}
