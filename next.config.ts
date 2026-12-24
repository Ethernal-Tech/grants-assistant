import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Only files, for GitHub Pages: there is no server.
  output: "export",
  trailingSlash: true,
  // A page that is still open reloads when this changes, which loses a key that is only in memory.
  // So it must stay the same when only the grants are new.
  generateBuildId: () => process.env.BUILD_ID || null,
  // "/repository-name" on github.io, empty on a domain of its own.
  basePath: process.env.NEXT_PUBLIC_BASE_PATH ?? "",
  agentRules: false,
  experimental: { agentUpgrade: false },
  // Only this folder.
  turbopack: { root: import.meta.dirname },
};

export default nextConfig;
