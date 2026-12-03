import path from "node:path";
import type { NextConfig } from "next";

const api = process.env.API_INTERNAL_URL ?? "http://localhost:4000";

const nextConfig: NextConfig = {
  turbopack: { root: path.resolve(__dirname, "../..") },
  // same-origin API: the browser never talks to :4000 directly, so no CORS
  async rewrites() {
    return [{ source: "/v1/:path*", destination: `${api}/v1/:path*` }];
  },
};
export default nextConfig;
