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
    // NB : pas de callback `authorized` ici. Le proxy devant aussi poser les
    // en-têtes CSP, il passe une fonction à `auth()` — ce qui court-circuite
    // `authorized`. La protection des routes est donc entièrement dans proxy.ts.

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
