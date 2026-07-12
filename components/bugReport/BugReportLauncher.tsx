import { useState } from "react";
import { FloatingBugButton } from "@/components/bugReport/FloatingBugButton";
import { BugReportSheet } from "@/components/bugReport/BugReportSheet";

// Hidden in local dev (addendum §3.1 - the Vite dev overlay/error toast owns
// that corner locally), visible in preview and production. Mounted from
// AppProviders rather than App.tsx directly: AppProviders only ever renders
// for an authenticated user with a loaded session (see RequireAuth/
// AppProviders), which is exactly the "authed only, never on /login" gate
// the addendum calls for - no separate auth check needed here.
export function BugReportLauncher() {
  const [open, setOpen] = useState(false);

  if (import.meta.env.DEV) return null;

  return (
    <>
      <FloatingBugButton onClick={() => setOpen(true)} />
      <BugReportSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}
