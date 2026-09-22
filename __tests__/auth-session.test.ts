// @vitest-environment node
// (jose vérifie les Uint8Array par realm : l'environnement jsdom fait échouer
// la signature HS256 avec un TextEncoder d'un autre realm)
import { SignJWT } from "jose";
import { afterEach, describe, expect, it, vi } from "vitest";
import { verifySessionToken } from "@/lib/auth/session";

const SECRET = new TextEncoder().encode("prestige-bottles-dev-secret-change-me");

async function makeToken(
  payload: Record<string, unknown>,
  options: { secret?: Uint8Array; expiresIn?: string } = {},
) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(options.expiresIn ?? "1h")
    .sign(options.secret ?? SECRET);
}

describe("verifySessionToken (protection des routes)", () => {
  it("accepte un token valide et restitue l'utilisateur", async () => {
    const token = await makeToken({
      sub: "user-1",
      email: "demo@prestigebottles.fr",
      name: "Demo",
      role: "user",
    });

    const session = await verifySessionToken(token);
    expect(session).toEqual({
      id: "user-1",
      email: "demo@prestigebottles.fr",
      name: "Demo",
      role: "user",
    });
  });

  it("reconnaît le rôle admin", async () => {
    const token = await makeToken({
      sub: "admin-1",
      email: "admin@prestigebottles.fr",
      name: "Admin",
      role: "admin",
    });

    const session = await verifySessionToken(token);
    expect(session?.role).toBe("admin");
  });

  it("replie tout rôle inconnu sur user (pas d'escalade)", async () => {
    const token = await makeToken({
      sub: "u",
      email: "e@e.fr",
      role: "superadmin",
    });

    const session = await verifySessionToken(token);
    expect(session?.role).toBe("user");
  });

  it("rejette un token signé avec un autre secret", async () => {
    const token = await makeToken(
      { sub: "user-1", email: "demo@prestigebottles.fr", role: "admin" },
      { secret: new TextEncoder().encode("wrong-secret") },
    );

    expect(await verifySessionToken(token)).toBeNull();
  });

  it("rejette un token expiré", async () => {
    const token = await new SignJWT({ sub: "user-1", email: "demo@prestigebottles.fr" })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt(Math.floor(Date.now() / 1000) - 7200)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 3600)
      .sign(SECRET);

    expect(await verifySessionToken(token)).toBeNull();
  });

  it("rejette les tokens absents ou malformés", async () => {
    expect(await verifySessionToken(null)).toBeNull();
    expect(await verifySessionToken(undefined)).toBeNull();
    expect(await verifySessionToken("")).toBeNull();
    expect(await verifySessionToken("not-a-jwt")).toBeNull();
    expect(await verifySessionToken("aaa.bbb.ccc")).toBeNull();
  });

  it("rejette un payload sans sub/email", async () => {
    const token = await makeToken({ role: "admin" });
    expect(await verifySessionToken(token)).toBeNull();
  });
});

afterEach(() => vi.unstubAllEnvs());

it("rejects development-signed sessions in production without a configured secret", async () => {
  const token = await makeToken({ sub: "admin-1", email: "admin@example.test", role: "admin" });
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("AUTH_SECRET", "");
  expect(await verifySessionToken(token)).toBeNull();
});

it("rejects signed sessions with no expiration", async () => {
  const token = await new SignJWT({ sub: "user-1", email: "user@example.test", role: "user" })
    .setProtectedHeader({ alg: "HS256" }).setIssuedAt().sign(SECRET);
  expect(await verifySessionToken(token)).toBeNull();
});
