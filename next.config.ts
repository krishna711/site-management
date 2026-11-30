import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["mysql2", "bullmq", "ioredis"],
};

export default nextConfig;
