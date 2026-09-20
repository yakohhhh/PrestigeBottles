function normalizeApiBase(value: string): string {
  return value.replace(/\/$/, '');
}

function getBrowserApiBase(): string | null {
  if (typeof window === 'undefined') {
    return null;
  }

  const { hostname } = window.location;
  const isLocalHost = hostname === 'localhost' || hostname === '127.0.0.1';
  const isPrivateIpv4 =
    /^10\./.test(hostname) ||
    /^192\.168\./.test(hostname) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(hostname);

  if (isLocalHost || isPrivateIpv4) {
    return `http://${hostname}:3001/api`;
  }

  return null;
}

export function getApiBase(): string {
  const configured = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();

  if (configured) {
    return normalizeApiBase(configured);
  }

  // Production uses the same-origin proxy; local direct access is dev-only.
  const browserApiBase = process.env.NODE_ENV === 'development' ? getBrowserApiBase() : null;
  if (browserApiBase) {
    return browserApiBase;
  }

  return '/backend-api';
}