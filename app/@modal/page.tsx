// Matches exactly "/" within the @modal slot. Needed alongside the catch-all
// below (rather than one optional catch-all) because Next.js won't allow an
// optional catch-all at the same specificity as the root route.
export default function ModalRoot() {
  return null;
}
