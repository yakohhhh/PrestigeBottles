type SecurityOptions = {
  development: boolean;
  apiBaseUrl?: string;
  devOrigins?: string[];
};

function apiOrigin(value: string | undefined, development: boolean): string[] {
  if (!value?.trim()) return [];
  const base = value.trim();
  if (base.startsWith("/") && !base.startsWith("//")) return [];
  const url = new URL(base);
  if (url.username || url.password || !["https:", ...(development ? ["http:"] : [])].includes(url.protocol)) {
    throw new Error("NEXT_PUBLIC_API_BASE_URL must be a relative path or an HTTPS URL (HTTP allowed in development only).");
  }
  return [url.origin];
}

export function contentSecurityPolicy(
  { development, apiBaseUrl, devOrigins = [] }: SecurityOptions,
  nonce?: string,
): string {
  const devConnections = development
    ? devOrigins.flatMap((host) => [`http://${host}:3001`, `ws://${host}:*`, `wss://${host}:*`])
    : [];
  const directives = [
    "default-src 'self'",
    [
      "script-src 'self'",
      ...(nonce ? [`'nonce-${nonce}'`, "'strict-dynamic'"] : []),
      ...(development ? ["'unsafe-eval'"] : []),
      "https://js.stripe.com https://*.js.stripe.com https://checkout.stripe.com",
    ].join(" "),
    "script-src-attr 'none'",
    // Radix, Framer Motion and Recharts use inline styles.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://images.unsplash.com https://assets.aceternity.com https://github.com https://avatars.githubusercontent.com https://*.stripe.com",
    "font-src 'self'",
    [
      "connect-src 'self' https://api.stripe.com https://checkout.stripe.com",
      ...apiOrigin(apiBaseUrl, development),
      ...devConnections,
    ].join(" "),
    "frame-src https://js.stripe.com https://*.js.stripe.com https://hooks.stripe.com https://checkout.stripe.com",
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self' https://checkout.stripe.com",
    "frame-ancestors 'none'",
    ...(!development ? ["upgrade-insecure-requests"] : []),
  ];
  return directives.join("; ");
}

export function securityHeaders(options: SecurityOptions) {
  return [
    // Fallback for assets/API responses; Proxy supplies a fresh nonce on HTML.
    { key: "Content-Security-Policy", value: contentSecurityPolicy(options) },
    ...(!options.development ? [{
      key: "Strict-Transport-Security",
      value: "max-age=63072000; includeSubDomains; preload",
    }] : []),
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    {
      key: "Permissions-Policy",
      value: 'camera=(self), microphone=(), geolocation=(), browsing-topics=(), payment=(self "https://js.stripe.com" "https://checkout.stripe.com")',
    },
  ];
}
