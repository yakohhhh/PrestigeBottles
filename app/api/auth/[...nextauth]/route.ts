import { handlers } from "@/auth";

// Expose tous les endpoints NextAuth sous /api/auth/* :
// signin, signout, callback OAuth (Google), session, csrf, etc.
export const { GET, POST } = handlers;
