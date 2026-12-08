import { describe, expect, it } from "vitest";
import { decodeSession, encodeSession } from "@/lib/auth";

describe("session cookie", () => {
  it("round-trips a signed user id", () => {
    expect(decodeSession(encodeSession("u_alice"))).toBe("u_alice");
  });
  it("rejects tampered or malformed tokens", () => {
    const token = encodeSession("u_alice");
    const forged = token.replace("u_alice", "u_bob");
    expect(decodeSession(forged)).toBeNull();
    expect(decodeSession("u_bob")).toBeNull();
    expect(decodeSession(undefined)).toBeNull();
  });
});
