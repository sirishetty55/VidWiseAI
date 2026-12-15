import path from "path";
import type { NextConfig } from "next";

const isVercel = Boolean(process.env.VERCEL);

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  ...(isVercel
    ? {}
    : {
        outputFileTracingRoot: path.resolve(__dirname),
        turbopack: {
          root: path.resolve(__dirname),
        },
      }),
};

export default nextConfig;
