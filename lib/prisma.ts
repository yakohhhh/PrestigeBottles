import { PrismaClient } from "@prisma/client";

// Singleton : en dev, le hot-reload de Next.js réinstancie les modules à chaque
// changement. Sans ce cache global, on ouvrirait une nouvelle connexion Prisma
// à chaque reload → "too many connections". On réutilise donc la même instance.
const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
