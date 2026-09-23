import { describe, it, expect } from "vitest"
import { safeCallbackUrl, DEFAULT_REDIRECT } from "@/lib/safe-callback-url"

describe("safeCallbackUrl", () => {
  it("keeps an internal path", () => {
    expect(safeCallbackUrl("/dashboard/cave")).toBe("/dashboard/cave")
  })

  it("keeps the query string of an internal path", () => {
    expect(safeCallbackUrl("/dashboard/cave?tri=millesime")).toBe(
      "/dashboard/cave?tri=millesime",
    )
  })

  it("falls back to the default when absent", () => {
    expect(safeCallbackUrl(undefined)).toBe(DEFAULT_REDIRECT)
    expect(safeCallbackUrl("")).toBe(DEFAULT_REDIRECT)
  })

  // Le cœur du garde-fou : sans lui, /login?callbackUrl=https://evil.example
  // enverrait l'utilisateur sur un domaine tiers juste après s'être
  // authentifié — le scénario de phishing classique.
  it("rejects an absolute URL", () => {
    expect(safeCallbackUrl("https://evil.example")).toBe(DEFAULT_REDIRECT)
    expect(safeCallbackUrl("http://evil.example/x")).toBe(DEFAULT_REDIRECT)
  })

  it("rejects a protocol-relative URL", () => {
    expect(safeCallbackUrl("//evil.example")).toBe(DEFAULT_REDIRECT)
  })

  it("rejects the backslash variant some browsers accept", () => {
    expect(safeCallbackUrl("/\\evil.example")).toBe(DEFAULT_REDIRECT)
  })

  it("rejects the auth pages, which would loop", () => {
    expect(safeCallbackUrl("/login")).toBe(DEFAULT_REDIRECT)
    expect(safeCallbackUrl("/register")).toBe(DEFAULT_REDIRECT)
    expect(safeCallbackUrl("/forgot-password?x=1")).toBe(DEFAULT_REDIRECT)
  })

  it("does not reject a path that merely starts with those names", () => {
    expect(safeCallbackUrl("/registered-bottles")).toBe("/registered-bottles")
  })

  it("takes the first entry when the param is repeated", () => {
    expect(safeCallbackUrl(["/dashboard/cave", "/autre"])).toBe("/dashboard/cave")
  })
})

it.each(["/\n/evil.example", "/\t/evil.example", "/dashboard/../login", "/login#fragment", "/a/../../login"])("rejects browser-normalised unsafe destination %j", (value) => {
  expect(safeCallbackUrl(value)).toBe(DEFAULT_REDIRECT)
})
