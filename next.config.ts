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
  serverExternalPackages: ["tesseract.js", "sharp", "heic-decode", "libheif-js", "@gutenye/ocr-node", "@gutenye/ocr-common", "@gutenye/ocr-models", "onnxruntime-node", "@techstark/opencv-js", "@nestjs/mapped-types", "class-transformer", "class-validator"],
  // Moteur PP-OCR (OCR_ENGINE=ppocr, docs/scan.md). onnxruntime-node livre ses binaires
  // pour toutes les plateformes (293 Mo) : seule la version Linux x64 (46 Mo) part dans
  // les fonctions Vercel (limite de 250 Mo). Les modèles et le binaire sont chargés par
  // un chemin calculé à l'exécution, que le traçage ne voit pas : ils sont ajoutés aux
  // deux routes qui portent le backend.
  outputFileTracingExcludes: {
    "*": [
      "node_modules/onnxruntime-node/bin/napi-v*/darwin/**",
      "node_modules/onnxruntime-node/bin/napi-v*/win32/**",
      "node_modules/onnxruntime-node/bin/napi-v*/linux/arm64/**",
    ],
  },
  outputFileTracingIncludes: Object.fromEntries(
    ["/api/embedded/**", "/backend-api/**"].map((route) => [
      route,
      ["node_modules/@gutenye/ocr-models/assets/**", "node_modules/onnxruntime-node/bin/napi-v*/linux/x64/**"],
    ]),
  ),
};

// Langue sans routage par URL (#203) : voir i18n/request.ts.
export default createNextIntlPlugin("./i18n/request.ts")(nextConfig);
