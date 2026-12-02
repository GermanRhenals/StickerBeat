import type { NextConfig } from "next";

const allowedOrigin = process.env.STICKERBEAT_ALLOWED_ORIGIN?.trim();

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    if (!allowedOrigin) return [];

    return [
      {
        source: "/api/:path*",
        headers: [
          { key: "Access-Control-Allow-Origin", value: allowedOrigin },
          {
            key: "Access-Control-Allow-Methods",
            value: "GET, HEAD, POST, OPTIONS",
          },
          {
            key: "Access-Control-Allow-Headers",
            value: "Content-Type, Range",
          },
          {
            key: "Access-Control-Expose-Headers",
            value:
              "Accept-Ranges, Content-Disposition, Content-Length, Content-Range",
          },
          { key: "Vary", value: "Origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
