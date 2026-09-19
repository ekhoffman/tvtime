import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fetchMock = vi.fn();

function jsonResponse(body: unknown, status = 200) {
  return { ok: status < 400, status, json: async () => body } as Response;
}

// The key is read once at module load, so each test re-imports the module
// after stubbing the env var it cares about.
async function loadClient(key: string) {
  vi.resetModules();
  vi.stubEnv("VITE_TMDB_API_KEY", key);
  return import("@/lib/tmdb/client");
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("isTmdbConfigured", () => {
  it("is false without a key", async () => {
    expect((await loadClient("")).isTmdbConfigured()).toBe(false);
  });

  it("is true with one", async () => {
    expect((await loadClient("abc")).isTmdbConfigured()).toBe(true);
  });
});

describe("getEpisodeImdbId", () => {
  it("resolves show -> TMDB id -> episode IMDb id, sending a v3 key as a query param", async () => {
    const { getEpisodeImdbId } = await loadClient("v3key");
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ tv_results: [{ id: 42 }] }))
      .mockResolvedValueOnce(jsonResponse({ imdb_id: "tt0000001" }));

    await expect(getEpisodeImdbId("tt9999999", 4, 1)).resolves.toBe("tt0000001");

    const findUrl = new URL(fetchMock.mock.calls[0][0]);
    expect(findUrl.pathname).toBe("/3/find/tt9999999");
    expect(findUrl.searchParams.get("api_key")).toBe("v3key");
    expect(new URL(fetchMock.mock.calls[1][0]).pathname).toBe("/3/tv/42/season/4/episode/1/external_ids");
  });

  it("sends a v4 read token as a Bearer header instead", async () => {
    const { getEpisodeImdbId } = await loadClient("eyJtoken");
    fetchMock.mockResolvedValueOnce(jsonResponse({ tv_results: [] }));

    await getEpisodeImdbId("tt8888888", 1, 1);

    expect(new URL(fetchMock.mock.calls[0][0]).searchParams.has("api_key")).toBe(false);
    expect(fetchMock.mock.calls[0][1]).toEqual({ headers: { Authorization: "Bearer eyJtoken" } });
  });

  it("returns null when TMDB doesn't know the show", async () => {
    const { getEpisodeImdbId } = await loadClient("k");
    fetchMock.mockResolvedValueOnce(jsonResponse({ tv_results: [] }));
    await expect(getEpisodeImdbId("tt7777777", 1, 1)).resolves.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("returns null when the episode has no IMDb id or isn't found", async () => {
    const { getEpisodeImdbId } = await loadClient("k");
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ tv_results: [{ id: 5 }] }))
      .mockResolvedValueOnce(jsonResponse({ imdb_id: null }));
    await expect(getEpisodeImdbId("tt6666666", 1, 1)).resolves.toBeNull();

    fetchMock.mockResolvedValueOnce(jsonResponse({}, 404));
    await expect(getEpisodeImdbId("tt6666666", 9, 9)).resolves.toBeNull();
  });

  it("reuses a show's TMDB id instead of looking it up again", async () => {
    const { getEpisodeImdbId } = await loadClient("k");
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ tv_results: [{ id: 5 }] }))
      .mockResolvedValueOnce(jsonResponse({ imdb_id: "tt1" }))
      .mockResolvedValueOnce(jsonResponse({ imdb_id: "tt2" }));
    await getEpisodeImdbId("tt5555555", 1, 1);
    await getEpisodeImdbId("tt5555555", 1, 2);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("throws on a server error so the caller can leave the episode unmarked", async () => {
    const { getEpisodeImdbId } = await loadClient("k");
    fetchMock.mockResolvedValueOnce(jsonResponse({}, 500));
    await expect(getEpisodeImdbId("tt4444444", 1, 1)).rejects.toThrow(/500/);
  });
});
