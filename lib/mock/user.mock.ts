import type { UserProfile } from "@/lib/data/types";

export async function getUserMock(): Promise<UserProfile> {
  return { email: "you@example.com" };
}
