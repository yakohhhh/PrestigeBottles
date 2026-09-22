import os from "node:os";
import type { NextConfig } from "next";
import { securityHeaders } from "./lib/security-headers";

function getAllowedDevOrigins() {
  const interfaces = os.networkInterfaces();
  const hosts = new Set<string>(["localhost", "127.0.0.1"]);

  for (const addresses of Object.values(interfaces)) {
    for (const address of addresses ?? []) {
      if (address.internal || address.family !== "IPv4") {
        continue;
      }

      hosts.add(address.address);
    }
  }

  return [...hosts];
}

const nextConfig: NextConfig = {
  poweredByHeader: false,
  allowedDevOrigins: getAllowedDevOrigins(),
  async headers() {
    return [{
      source: "/:path*",
      headers: securityHeaders({
        development: process.env.NODE_ENV === "development",
        apiBaseUrl: process.env.NEXT_PUBLIC_API_BASE_URL,
        devOrigins: getAllowedDevOrigins(),
      }),
    }];
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
      {
        protocol: "https",
        hostname: "assets.aceternity.com",
      },
    ],
  },
  // Modules natifs / lourds à ne pas bundler (OCR serverless).
  serverExternalPackages: ["tesseract.js", "sharp"],
  async rewrites() {
    // Trois modes pour /backend-api/* :
    // 1. BACKEND_ORIGIN défini → backend NestJS déployé (Render, Railway...)
    // 2. Vercel (ou EMBEDDED_BACKEND=1) sans BACKEND_ORIGIN → backend embarqué
    //    serverless (app/api/embedded) : rien à démarrer sur le port 3001.
    // 3. Sinon (dev / CI local) → backend NestJS local sur 3001.
    const externalBackend = process.env.BACKEND_ORIGIN?.trim().replace(/\/$/, "");
    const useEmbedded =
      !externalBackend && (!!process.env.VERCEL || process.env.EMBEDDED_BACKEND === "1");
    const destination = externalBackend
      ? `${externalBackend}/api/:path*`
      : useEmbedded
        ? "/api/embedded/:path*"
        : "http://127.0.0.1:3001/api/:path*";

    return [
      {
        source: "/backend-api/:path*",
        destination,
      },
    ];
  },
};

export default nextConfig;
