import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { createClient } from "@/lib/supabase/client";

export function LoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);

    const supabase = createClient();
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });

    if (signInError) {
      setError(signInError.message);
      setPending(false);
      return;
    }

    // No router.refresh() equivalent needed - there's no server-rendered
    // cache to invalidate; RequireAuth's onAuthStateChange listener picks up
    // the new session and this navigate is just for immediate responsiveness.
    navigate("/", { replace: true });
  }

  return (
    <div className="flex min-h-dvh flex-col justify-center px-7" style={{ background: "var(--color-bg)" }}>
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

      <form className="flex flex-col" onSubmit={handleSubmit}>
        <label className="mb-3.5 flex flex-col gap-1">
          <span className="text-xs font-bold" style={{ color: "var(--color-text-secondary)" }}>
            Email
          </span>
          <input
            type="email"
            value={email}
            autoComplete="email"
            aria-describedby={error ? "login-error" : undefined}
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
            autoComplete="current-password"
            aria-describedby={error ? "login-error" : undefined}
            onChange={(e) => setPassword(e.target.value)}
            className="rounded-chip px-4 py-3.5 text-[15px] font-bold tracking-widest outline-none"
            style={{ background: "var(--color-card)", color: "var(--color-text-primary)" }}
          />
        </label>

        {error && (
          <p id="login-error" role="alert" className="mb-3.5 text-[13px] font-semibold" style={{ color: "var(--color-destructive)" }}>
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={pending}
          className="rounded-full py-3.5 text-center text-[15px] font-extrabold text-white disabled:opacity-60"
          style={{ background: "var(--color-accent)" }}
        >
          {pending ? "Signing In…" : "Sign In"}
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
