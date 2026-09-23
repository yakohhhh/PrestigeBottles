import { createHmac, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';

function signature(ip: string, timestamp: string, method: string, path: string): string | undefined {
  const secret = process.env.AUTH_SECRET?.trim();
  if (!secret || Buffer.byteLength(secret) < 32) return undefined;
  return createHmac('sha256', secret).update(JSON.stringify(['pb-proxy-ip-v1', ip, timestamp, method, path])).digest('hex');
}

/** Only the authenticated Next proxy may assert a client IP to remote Nest. */
export function proxyClientHeaders(ip: string, method: string, path: string, now = Date.now()): Record<string, string> {
  const timestamp = String(now);
  const proof = signature(ip, timestamp, method, path);
  return proof && isIP(ip) ? { 'x-pb-client-ip': ip, 'x-pb-client-time': timestamp, 'x-pb-client-proof': proof } : {};
}

export function verifiedProxyClientIp(headers: Record<string, string | string[] | undefined>, method: string, path: string, now = Date.now()): string | undefined {
  const ip = headers['x-pb-client-ip'];
  const timestamp = headers['x-pb-client-time'];
  const proof = headers['x-pb-client-proof'];
  if (typeof ip !== 'string' || !isIP(ip) || typeof timestamp !== 'string' || !/^\d+$/.test(timestamp) ||
      Math.abs(now - Number(timestamp)) > 60000 || typeof proof !== 'string' || !/^[a-f0-9]{64}$/.test(proof)) return undefined;
  const expected = signature(ip, timestamp, method, path);
  if (expected && timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(proof, 'hex'))) return ip;
  return undefined;
}
