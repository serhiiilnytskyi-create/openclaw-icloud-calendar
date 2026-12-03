import { describe, expect, it } from "vitest";
import { CalDavClient, type FetchLike } from "../src/caldav/client.js";
import { safeExternalText, safeHttpError, trustedRedirectTarget } from "../src/security-hardening.js";

describe("security hardening primitives", () => {
  it("allows HTTPS iCloud CalDAV shard redirects", () => {
    expect(trustedRedirectTarget("https://p12-caldav.icloud.com/", "https://caldav.icloud.com")).toBe("https://p12-caldav.icloud.com/");
  });
  it.each(["http://p12-caldav.icloud.com/", "https://evil.icloud.com/", "https://icloud.com.evil.test/", "https://user:pass@p12-caldav.icloud.com/", "https://p12-caldav.icloud.com:8443/"])("rejects unsafe redirect %s", (url) => {
    expect(trustedRedirectTarget(url, "https://caldav.icloud.com")).toBeNull();
  });
  it("allows only same-origin HTTPS redirects for custom CalDAV hosts", () => {
    expect(trustedRedirectTarget("https://dav.example.test/moved", "https://dav.example.test/root")).toBe("https://dav.example.test/moved");
    expect(trustedRedirectTarget("https://other.example.test/moved", "https://dav.example.test/root")).toBeNull();
  });
  it("removes controls and bounds hostile text", () => {
    expect(safeExternalText("ok\u0000\u001btext", 5)).toBe("ok�te");
    expect(safeExternalText("a\u202Eb")).toBe("ab");
  });
  it("never echoes server-supplied response content", () => {
    expect(safeHttpError("REPORT", 500)).toBe("REPORT failed (HTTP 500)");
  });
  it("forwards Basic auth only across the approved iCloud shard hop", async () => {
    const calls: Array<{url:string; auth:string|null}> = [];
    const fetcher: FetchLike = async (input, init) => {
      calls.push({url: String(input), auth: new Headers(init.headers).get("authorization")});
      if (calls.length === 1) return new Response(null, {status: 302, headers: {location:"https://p12-caldav.icloud.com/principal/"}});
      return new Response("ok", {status:200});
    };
    const client = new CalDavClient({serverUrl:"https://caldav.icloud.com", username:"person@example.test", password:"synthetic", fetch:fetcher});
    await client.request("GET", "https://caldav.icloud.com/");
    expect(calls.map(c=>new URL(c.url).hostname)).toEqual(["caldav.icloud.com","p12-caldav.icloud.com"]);
    expect(calls[0].auth).toBe(calls[1].auth);
  });
  it("never requests an untrusted redirect destination", async () => {
    let calls=0;
    const fetcher: FetchLike = async () => { calls++; return new Response(null,{status:302,headers:{location:"https://attacker.invalid/steal"}}); };
    const client = new CalDavClient({serverUrl:"https://caldav.icloud.com",username:"person@example.test",password:"synthetic",fetch:fetcher});
    await expect(client.request("GET","https://caldav.icloud.com/")).rejects.toThrow(/untrusted host/);
    expect(calls).toBe(1);
  });
  it("rejects plaintext loopback endpoints", () => {
    expect(() => new CalDavClient({serverUrl:"http://localhost:7777",username:"x",password:"y"})).toThrow(/HTTPS/);
  });
  it("does not return server response bodies in HTTP errors", async () => {
    const fetcher: FetchLike = async () => new Response("synthetic-secret-server-detail", {status:400});
    const client = new CalDavClient({serverUrl:"https://caldav.icloud.com",username:"person@example.test",password:"synthetic",fetch:fetcher});
    const error = await client.request("GET","https://caldav.icloud.com/").then(() => null, (e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toBe("GET failed (HTTP 400)");
    expect((error as Error).message).not.toContain("synthetic-secret-server-detail");
  });
  it("does not allow request options to replace Basic auth", async () => {
    let authorization = "";
    const fetcher: FetchLike = async (_input, init) => { authorization = new Headers(init.headers).get("authorization") || ""; return new Response("ok",{status:200}); };
    const client = new CalDavClient({serverUrl:"https://caldav.icloud.com",username:"person@example.test",password:"synthetic",fetch:fetcher});
    await client.request("GET","https://caldav.icloud.com/",{headers:{Authorization:"Bearer attacker"}});
    expect(authorization.startsWith("Basic ")).toBe(true);
  });

});
