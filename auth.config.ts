import type { NextAuthConfig } from "next-auth";
import Google from "next-auth/providers/google";

// Config "edge-safe" : PAS d'adapter Prisma ni de bcrypt ici, car ce fichier est
// aussi chargé par le middleware (runtime Edge, sans accès Node).
// Le provider Credentials (qui a besoin de bcrypt/Prisma) est ajouté dans auth.ts.
export const authConfig = {
  pages: {
    signIn: "/login",
  },
  providers: [
    // Auth.js lit automatiquement AUTH_GOOGLE_ID / AUTH_GOOGLE_SECRET dans l'env.
    Google,
  ],
  callbacks: {
    // Appelé par le middleware : autorise ou non l'accès à une route.
    authorized({ auth, request: { nextUrl } }) {
      const isLoggedIn = !!auth?.user;
      const isOnDashboard = nextUrl.pathname.startsWith("/dashboard");
      if (isOnDashboard) {
        // Non connecté sur /dashboard → NextAuth redirige vers pages.signIn
        return isLoggedIn;
      }
      return true;
    },
    // Persiste l'id user dans le token JWT.
    jwt({ token, user }) {
      if (user) token.id = user.id;
      return token;
    },
    // Expose l'id user côté session (session.user.id).
    session({ session, token }) {
      if (token.id && session.user) {
        session.user.id = token.id as string;
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
