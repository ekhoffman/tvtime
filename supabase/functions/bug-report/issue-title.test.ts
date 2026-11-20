import { describe, expect, it } from "vitest";
import { buildIssueTitle } from "./issue-title.ts";

describe("buildIssueTitle", () => {
  it("uses only the first line of a multi-line description", () => {
    expect(buildIssueTitle("Testing!\nFor funsies.")).toBe("[Bug] Testing!");
    expect(buildIssueTitle("Testing!\r\nFor funsies.")).toBe("[Bug] Testing!");
  });

  it("ignores leading blank lines and collapses internal whitespace", () => {
    expect(buildIssueTitle("\n\n  Search   is\tbroken  \nmore detail")).toBe("[Bug] Search is broken");
  });

  it("truncates a long first line to 60 characters with an ellipsis", () => {
    const line = "a".repeat(80);
    expect(buildIssueTitle(line)).toBe(`[Bug] ${"a".repeat(60)}…`);
  });

  it("leaves a short single-line description untouched", () => {
    expect(buildIssueTitle("Episode sheet won't close")).toBe("[Bug] Episode sheet won't close");
  });
});
