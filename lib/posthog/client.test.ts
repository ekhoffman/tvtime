import { describe, expect, it, vi, afterEach } from "vitest";

const captureException = vi.fn();
vi.mock("posthog-js", () => ({
  default: { init: vi.fn(), get_session_id: vi.fn(), captureException },
}));

// reportError is ErrorBoundary's reporting path for render-tree crashes
// (see components/ErrorBoundary.tsx) - it must stay gated the same way
// initPosthog is (production only, real key present), since dev/preview
// share the same real PostHog project as prod (see client.ts's comment).
describe("reportError", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    captureException.mockClear();
  });

  it("does not report outside production", async () => {
    vi.stubEnv("VITE_APP_ENV", "development");
    vi.stubEnv("VITE_POSTHOG_KEY", "phc_test");
    const { reportError } = await import("./client");
    reportError(new Error("boom"));
    expect(captureException).not.toHaveBeenCalled();
  });

  it("does not report when no PostHog key is configured", async () => {
    vi.stubEnv("VITE_APP_ENV", "production");
    vi.stubEnv("VITE_POSTHOG_KEY", "");
    const { reportError } = await import("./client");
    reportError(new Error("boom"));
    expect(captureException).not.toHaveBeenCalled();
  });

  it("reports to PostHog with extra context in production", async () => {
    vi.stubEnv("VITE_APP_ENV", "production");
    vi.stubEnv("VITE_POSTHOG_KEY", "phc_test");
    const { reportError } = await import("./client");
    const error = new Error("boom");
    reportError(error, { react_component_stack: "at Foo" });
    expect(captureException).toHaveBeenCalledWith(error, { react_component_stack: "at Foo" });
  });
});
