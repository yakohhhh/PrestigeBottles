function normalizeApiBase(value: string): string {
  return value.replace(/\/$/, '');
}

export function getApiBase(): string {
  const configured = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();

  if (configured) {
    return normalizeApiBase(configured);
  }

  // Toujours le proxy same-origin (/backend-api → rewrite Next) : la session
  // est un cookie HttpOnly qui n'est transmis qu'en same-origin, un appel
  // direct cross-origin vers :3001 arriverait donc non authentifié. Le proxy
  // couvre aussi l'accès LAN en dev (un téléphone sur http://192.168.x.x:3000
  // passe par le rewrite vers le backend local) et le backend embarqué en
  // production serverless.
  return '/backend-api';
}
