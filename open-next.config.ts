import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// No incrementalCache override (e.g. the R2-backed one) - R2 needs a
// payment method on file even for free-tier usage, and this app is almost
// entirely per-request dynamic rendering (auth-gated, per-user data), so
// there's little ISR/data-cache benefit to lose by using the default
// in-memory cache instead.
export default defineCloudflareConfig();
