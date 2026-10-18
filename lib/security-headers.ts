type SecurityOptions = {
  development: boolean;
  apiBaseUrl?: string;
  devOrigins?: string[];
  /**
   * URL du projet Supabase (NEXT_PUBLIC_SUPABASE_URL). Par défaut lue dans
   * l'environnement ; `null` la désactive explicitement (tests).
   */
  supabaseUrl?: string | null;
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

/**
 * Origines du projet Supabase pour le temps réel du navigateur (tables
 * publiques, clé publishable) : HTTPS pour l'API et WSS pour Realtime, sur
 * l'hôte exact du projet — jamais un joker `*.supabase.co`.
 * Une URL invalide n'ouvre rien (le client se rabat sur l'actualisation).
 */
function supabaseOrigins(value: string | null | undefined, development: boolean): { https: string[]; wss: string[] } {
  const none = { https: [], wss: [] };
  if (!value?.trim()) return none;
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return none;
  }
  if (url.username || url.password) return none;
  if (url.protocol === "https:") return { https: [url.origin], wss: [`wss://${url.host}`] };
  // Supabase local (`supabase start`) : HTTP/WS en développement uniquement.
  if (development && url.protocol === "http:") return { https: [url.origin], wss: [`ws://${url.host}`] };
  return none;
}

export function contentSecurityPolicy(
  { development, apiBaseUrl, devOrigins = [], supabaseUrl }: SecurityOptions,
  nonce?: string,
): string {
  const supabase = supabaseOrigins(
    supabaseUrl === undefined ? process.env.NEXT_PUBLIC_SUPABASE_URL : supabaseUrl,
    development,
  );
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
    [
      "img-src 'self' data: blob: https://images.unsplash.com https://assets.aceternity.com https://github.com https://avatars.githubusercontent.com https://*.stripe.com",
      // Visuels du catalogue et des annonces servis par Supabase Storage.
      ...supabase.https,
    ].join(" "),
    "font-src 'self'",
    [
      "connect-src 'self' https://api.stripe.com https://checkout.stripe.com",
      ...apiOrigin(apiBaseUrl, development),
      ...supabase.https,
      ...supabase.wss,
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
