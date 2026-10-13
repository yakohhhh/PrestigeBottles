import { isIPv4, isIPv6 } from 'node:net';

/**
 * Clé de limitation de débit pour une IP cliente (#63).
 *
 * Un fournisseur attribue généralement un préfixe IPv6 /64 entier à un même
 * abonné : compter adresse par adresse permettrait de changer d'IP à chaque
 * tentative. Les adresses IPv6 sont donc regroupées par /64, et une IPv4
 * encapsulée (`::ffff:203.0.113.7`) est ramenée à l'IPv4.
 */
export function rateLimitKey(ip: string): string {
  const value = ip.trim();
  if (isIPv4(value)) return value;
  if (!isIPv6(value)) return value;
  const hextets = expandIPv6(value.split('%')[0]);
  // IPv4 encapsulée : ::ffff:0:0/96 (IPv4-mapped) et 64:ff9b::/96 (NAT64), où chaque
  // client IPv4 d'une passerelle partagerait sinon le même /64.
  const mapped = hextets.slice(0, 5).every((part) => part === 0) && hextets[5] === 0xffff;
  const nat64 = hextets[0] === 0x64 && hextets[1] === 0xff9b && hextets.slice(2, 6).every((part) => part === 0);
  if (mapped || nat64) return `${hextets[6] >> 8}.${hextets[6] & 0xff}.${hextets[7] >> 8}.${hextets[7] & 0xff}`;
  return `${hextets.slice(0, 4).map((part) => part.toString(16)).join(':')}::/64`;
}

/** `2001:db8::1` → huit groupes de 16 bits ; gère une IPv4 finale (`::ffff:1.2.3.4`). */
function expandIPv6(address: string): number[] {
  let text = address.toLowerCase();
  const ipv4 = /(\d{1,3}(?:\.\d{1,3}){3})$/.exec(text);
  if (ipv4) {
    const [a, b, c, d] = ipv4[1].split('.').map(Number);
    text = `${text.slice(0, ipv4.index)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const [head, tail] = text.split('::');
  const left = head ? head.split(':') : [];
  const right = tail === undefined ? [] : tail ? tail.split(':') : [];
  const missing = 8 - left.length - right.length;
  const parts = tail === undefined ? left : [...left, ...Array.from({ length: missing }, () => '0'), ...right];
  return parts.map((part) => Number.parseInt(part || '0', 16));
}
