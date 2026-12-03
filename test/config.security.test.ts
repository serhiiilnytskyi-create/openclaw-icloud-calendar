import { afterEach, describe, expect, it } from "vitest";
import { chmodSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isSecretRef, resolveSecretRef } from "../src/config.js";

const dirs: string[] = [];
afterEach(() => { for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true }); });
function secretFile(mode: number): string {
  const dir = mkdtempSync(join(tmpdir(), "calendar-secretref-")); dirs.push(dir);
  const path = join(dir, "secrets.json");
  writeFileSync(path, JSON.stringify({ calendar: { password: "synthetic-test-value" } }), { mode: 0o600 });
  chmodSync(path, mode);
  return path;
}

describe("SecretRef safety", () => {
  it("accepts only supported reference shapes", () => {
    expect(isSecretRef({ source: "file", provider: "secrets", id: "/calendar/password" })).toBe(true);
    expect(isSecretRef({ source: "exec", provider: "secrets", id: "/x" })).toBe(false);
    expect(resolveSecretRef({ source: "env", provider: "env", id: "bad=name" })).toBeUndefined();
  });
  it("resolves a private owned file by JSON pointer", () => {
    expect(resolveSecretRef({ source: "file", provider: "secrets", id: "/calendar/password" }, secretFile(0o600))).toBe("synthetic-test-value");
  });
  it("fails closed for group/world-readable files", () => {
    expect(resolveSecretRef({ source: "file", provider: "secrets", id: "/calendar/password" }, secretFile(0o644))).toBeUndefined();
  });
  it("rejects symlinked secret stores", () => {
    const path = secretFile(0o600); const dir = dirs[dirs.length - 1];
    const link = join(dir, "linked.json"); symlinkSync(path, link);
    expect(resolveSecretRef({ source: "file", provider: "secrets", id: "/calendar/password" }, link)).toBeUndefined();
  });
});
