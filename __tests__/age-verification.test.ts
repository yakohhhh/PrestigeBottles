import { beforeEach, describe, expect, it } from "vitest";
import {
  AGE_VERIFICATION_COOKIE,
  AGE_VERIFICATION_MAX_AGE,
  isAgeVerified,
  setAgeVerified,
} from "@/lib/age-verification";

describe("age verification cookie", () => {
  beforeEach(() => {
    document.cookie = `${AGE_VERIFICATION_COOKIE}=; Max-Age=0; Path=/`;
  });

  it("is not verified before consent", () => {
    expect(isAgeVerified()).toBe(false);
  });

  it("stores a verified cookie for 30 days", () => {
    setAgeVerified();

    expect(isAgeVerified()).toBe(true);
    expect(document.cookie).toContain(`${AGE_VERIFICATION_COOKIE}=true`);
    expect(AGE_VERIFICATION_MAX_AGE).toBe(60 * 60 * 24 * 30);
  });
});
