import os from "node:os";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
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
  // Anciennes pages légales en droit français (#37) : les CGV laissent place aux conditions d'utilisation.
  async redirects() {
    return [
      { source: "/mentions-legales", destination: "/aviso-legal", permanent: true },
      { source: "/confidentialite", destination: "/privacidad", permanent: true },
      { source: "/cgv", destination: "/terminos-de-uso", permanent: true },
    ];
  },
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
  serverExternalPackages: ["tesseract.js", "sharp", "heic-decode", "libheif-js", "@nestjs/mapped-types", "class-transformer", "class-validator"],
};

// Langue sans routage par URL (#203) : voir i18n/request.ts.
export default createNextIntlPlugin("./i18n/request.ts")(nextConfig);
