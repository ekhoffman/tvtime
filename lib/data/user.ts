import type { UserProfile } from "@/lib/data/types";
import { getUserMock } from "@/lib/mock/user.mock";

// Phase 1: mock-backed. Phase 4 replaces the body with a real Supabase Auth
// user lookup using the same signature.
export async function getUser(_userId: string): Promise<UserProfile> {
  return getUserMock();
}
