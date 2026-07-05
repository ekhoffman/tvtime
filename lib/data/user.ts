import type { UserProfile } from "@/lib/data/types";
import { createClient } from "@/lib/supabase/server";

export async function getUser(): Promise<UserProfile> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { email: user?.email ?? "", pendingEmail: user?.new_email || undefined };
}
