import { describe, expect, it, vi, afterEach } from "vitest";
import { isStandalonePWA } from "@/lib/pwa/isStandalonePWA";

// No jsdom/happy-dom environment is configured for this project's Vitest
// setup (see vitest.config.ts) - `window` doesn't exist by default under
// Node, so it has to be stubbed wholesale rather than patched piecemeal.
function stubWindow(overrides: { matches?: boolean; standalone?: boolean } = {}) {
  vi.stubGlobal("window", {
    matchMedia: vi.fn().mockReturnValue({ matches: overrides.matches ?? false }),
    navigator: { standalone: overrides.standalone },
  });
}

describe("isStandalonePWA", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns false when window is unavailable", () => {
    expect(isStandalonePWA()).toBe(false);
  });

  it("returns false in a regular browser tab", () => {
    stubWindow({ matches: false, standalone: false });
    expect(isStandalonePWA()).toBe(false);
  });

  it("returns true when display-mode: standalone matches", () => {
    stubWindow({ matches: true });
    expect(isStandalonePWA()).toBe(true);
  });

  it("returns true for iOS's legacy navigator.standalone flag", () => {
    stubWindow({ matches: false, standalone: true });
    expect(isStandalonePWA()).toBe(true);
  });
});
