// Per Next.js docs (parallel-routes.md): client-side navigation to a route
// that doesn't match this slot leaves its last-rendered content visible
// unless it's matched to a page that returns null. This catch-all matches
// every deeper URL (`/show/6`, `/search`, `/settings`, etc.) except the
// intercepted `(.)episode/[episodeId]` route (more specific, always wins),
// so navigating anywhere else - e.g. tapping the show badge to go to Show
// Detail - closes the episode sheet.
export default function ModalCatchAll() {
  return null;
}
