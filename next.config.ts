import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The dev badge sat on the reader's desk.
  devIndicators: false,
  // Published stories are read from disk by the API routes.
  outputFileTracingIncludes: { "/api/**": ["./published/stories/*.json"] },
};

export default nextConfig;
