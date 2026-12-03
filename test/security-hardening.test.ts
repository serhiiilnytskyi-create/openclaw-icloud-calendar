import { describe, expect, it } from "vitest";
import { safeExternalText, safeHttpError, trustedRedirectTarget } from "../src/security-hardening.js";

describe("security hardening primitives", () => {
  it("allows HTTPS iCloud CalDAV redirect hosts", () => {
    expect(trustedRedirectTarget("https://p12-caldav.icloud.com/", "https://caldav.icloud.com")).toBe("https://p12-caldav.icloud.com/");
  });
  it.each(["http://p12-caldav.icloud.com/", "https://evil.icloud.com/", "https://icloud.com.evil.test/", "https://user:pass@p12-caldav.icloud.com/", "https://p12-caldav.icloud.com:8443/"])("rejects unsafe redirect %s", (url) => {
    expect(trustedRedirectTarget(url, "https://caldav.icloud.com")).toBeNull();
  });
  it("removes control bytes and bounds untrusted text", () => {
    expect(safeExternalText("ok\u0000\u001btext", 5)).toBe("ok�te");
  });
  it("never echoes server-supplied response content", () => {
    expect(safeHttpError("REPORT", 500)).toBe("REPORT failed (HTTP 500)");
  });
});
