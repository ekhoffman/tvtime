import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchLatestBuild, isOutdated } from "@/lib/pwa/latest-build";

const build = (commit: string, version = "1.0.0") => ({ version, commit });

describe("isOutdated", () => {
  it("is false until the latest build is known", () => {
    expect(isOutdated(build("aaa"), null)).toBe(false);
  });

  it("is false when running the latest commit", () => {
    expect(isOutdated(build("aaa"), build("aaa"))).toBe(false);
  });

  it("is true when a newer version is deployed", () => {
    expect(isOutdated(build("aaa"), build("bbb", "1.0.1"))).toBe(true);
  });

  it("is false when a different commit is deployed under the same version", () => {
    expect(isOutdated(build("aaa"), build("bbb"))).toBe(false);
  });

  it("is false when the deployed version is older (a rollback)", () => {
    expect(isOutdated(build("aaa", "1.0.1"), build("bbb", "1.0.0"))).toBe(false);
  });

  it("never nags a local (non-deployed) build, or a local version.json", () => {
    expect(isOutdated(build("local"), build("bbb", "1.0.1"))).toBe(false);
    expect(isOutdated(build("aaa"), build("local", "1.0.1"))).toBe(false);
  });
});

describe("fetchLatestBuild", () => {
  afterEach(() => vi.unstubAllGlobals());

  function stubFetch(response: Partial<Response> | Error) {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => (response instanceof Error ? Promise.reject(response) : Promise.resolve(response))),
    );
  }

  it("returns the deployed build's version and commit", async () => {
    stubFetch({ ok: true, json: async () => ({ version: "2.5.0", commit: "abc" }) });
    await expect(fetchLatestBuild()).resolves.toEqual({ version: "2.5.0", commit: "abc", releases: [] });
  });

  it("keeps well-formed releases and drops malformed ones", async () => {
    const good = { version: "2.5.0", date: "2026-09-18", entries: [{ tag: "NEW", text: "Thing" }] };
    stubFetch({ ok: true, json: async () => ({ version: "2.5.0", commit: "abc", releases: [good, { version: 3 }] }) });
    await expect(fetchLatestBuild()).resolves.toEqual({ version: "2.5.0", commit: "abc", releases: [good] });
  });

  it("asks for a fresh copy, bypassing caches", async () => {
    stubFetch({ ok: true, json: async () => ({ version: "1", commit: "a" }) });
    await fetchLatestBuild();
    const [url, init] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toMatch(/^\/version\.json\?t=\d+$/);
    expect(init).toEqual({ cache: "no-store" });
  });

  it("returns null on a network error, bad status, or non-version payload", async () => {
    stubFetch(new Error("offline"));
    await expect(fetchLatestBuild()).resolves.toBeNull();
    stubFetch({ ok: false });
    await expect(fetchLatestBuild()).resolves.toBeNull();
    // e.g. the dev server answering /version.json with index.html
    stubFetch({ ok: true, json: async () => Promise.reject(new SyntaxError("not json")) });
    await expect(fetchLatestBuild()).resolves.toBeNull();
    stubFetch({ ok: true, json: async () => ({ hello: "world" }) });
    await expect(fetchLatestBuild()).resolves.toBeNull();
  });
});
