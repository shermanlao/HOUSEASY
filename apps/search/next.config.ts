import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: [
    "node-cron",
    "@prisma/client",
    "tesseract.js",
    "tesseract.js-core",
    "jimp",
  ],
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "**.28hse.com" },
      { protocol: "https", hostname: "**.squarefoot.com.hk" },
      { protocol: "http", hostname: "**.28hse.com" },
    ],
  },
};

export default nextConfig;
