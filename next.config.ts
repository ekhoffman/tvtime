import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [new URL("https://static.tvmaze.com/**")],
  },
  experimental: {
    serverActions: {
      // Dev-only: Next checks the browser's Origin host against whatever
      // x-forwarded-host/Host header the request arrives with, to guard
      // against cross-site Server Action calls. The Codespaces port-forward
      // tunnel stamps its own public x-forwarded-host even when the browser
      // itself is pointed at plain localhost:3000, so the two never agree
      // unless localhost:3000 (the actual Origin) is allow-listed here.
      allowedOrigins: ["localhost:3000"],
    },
  },
};

export default nextConfig;
