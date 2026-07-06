"use server";

import { createClient } from "@/lib/supabase/server";
import type { ThemePreference } from "@/lib/theme/ThemeProvider";

// Server-side half of theme persistence (PRD §7: "Persist the setting in DB
// so it follows the user across devices"). The client-side fast path
// (localStorage, applied by the blocking init script before first paint)
// stays the source of truth for this device's next load - these two just
// keep it in sync with what's saved for the user.

// Null specifically means "no authoritative value to reconcile with" (logged
// out, e.g. on /login) - distinct from a logged-in user's own "system"
// default, which IS authoritative and should still overwrite a stale
// explicit light/dark preference left on this device from a previous session.
export async function getThemePreference(): Promise<ThemePreference | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase.from("user_settings").select("theme").eq("user_id", user.id).maybeSingle();
  return (data?.theme as ThemePreference | undefined) ?? "system";
}

export async function setThemePreference(theme: ThemePreference): Promise<void> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const { error } = await supabase.from("user_settings").upsert({ user_id: user.id, theme }, { onConflict: "user_id" });
  if (error) throw new Error(`Failed to persist theme preference: ${error.message}`);
}
