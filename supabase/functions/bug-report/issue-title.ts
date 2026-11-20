// Kept free of Deno globals / npm: imports so Vitest can unit-test it
// directly (see issue-title.test.ts) even though the rest of this function
// only runs under Deno.

const TITLE_MAX = 60;

// GitHub issue titles are single-line - a raw slice of a multi-line
// description carried the line break straight into the title (issue #20's
// "[Bug] Testing!\nFor funsies."), so only the first line is used here.
export function buildIssueTitle(description: string): string {
  const firstLine = description.trim().split(/\r?\n/)[0].replace(/\s+/g, " ").trim();
  const truncated = firstLine.length > TITLE_MAX ? `${firstLine.slice(0, TITLE_MAX)}…` : firstLine;
  return `[Bug] ${truncated}`;
}
