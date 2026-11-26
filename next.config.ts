import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The dev badge sat on the reader's desk.
  devIndicators: false,
  // Published stories are read from disk by the pages and the API routes.
  outputFileTracingIncludes: { "/*": ["./published/stories/*.json"] },
  // The store builds its paths at run time, so the build would otherwise bundle the whole
  // project with every route: the pictures alone are hundreds of megabytes, and on Vercel
  // that splits the routes into more functions than the plan allows.
  outputFileTracingExcludes: { "/*": ["./public/**/*", "./data/**/*", "./modal/**/*", "./scripts/**/*"] },
};

export default nextConfig;
