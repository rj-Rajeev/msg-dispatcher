import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: ["@prisma/client", "bcryptjs", "twilio", "ioredis", "bullmq"],
};

export default nextConfig;
