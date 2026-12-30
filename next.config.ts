import type { NextConfig } from "next";

const config: NextConfig = {
  devIndicators: false,
  poweredByHeader: false,
  redirects: async () => [{ source: "/", destination: "/today", permanent: false }],
};

export default config;
