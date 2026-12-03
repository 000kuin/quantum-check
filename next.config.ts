import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // A plain static site (out/), served by GitHub Pages. Static exports don't
  // support Cache Components or Partial Prefetching, so both stay off.
  output: "export",
  // GitHub Pages serves the site under /quantum-check; the deploy workflow
  // sets this from actions/configure-pages. Empty locally.
  basePath: process.env.PAGES_BASE_PATH || "",
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
