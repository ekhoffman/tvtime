import type { UserProfile } from "@/lib/data/types";
import { createClient } from "@/lib/supabase/client";

export async function getUser(): Promise<UserProfile> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { id: user?.id ?? "", email: user?.email ?? "", pendingEmail: user?.new_email || undefined };
}
