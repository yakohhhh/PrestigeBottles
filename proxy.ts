import NextAuth from "next-auth";
import { authConfig } from "@/auth.config";

// Proxy (ex-"middleware", renommé en Next.js 16) : instancié avec la config
// edge-safe (SANS Prisma ni bcrypt), car il tourne sur le runtime Edge.
// La logique de protection est dans le callback `authorized` de auth.config.ts :
// non connecté sur /dashboard → redirection vers /login (pages.signIn).
const { auth } = NextAuth(authConfig);

// Next.js exige un export de fonction (default) explicite.
export default auth;

// Ne fait tourner le proxy que sur les routes du dashboard.
export const config = {
  matcher: ["/dashboard/:path*"],
};
