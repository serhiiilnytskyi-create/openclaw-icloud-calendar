/** Strict URL trust rules for credential-bearing CalDAV requests. */
export function trustedRedirectTarget(raw: string, originRaw: string): string | null {
  try {
    const u = new URL(raw, originRaw);
    const origin = new URL(originRaw);
    if (u.protocol !== "https:" || u.username || u.password || u.hash) return null;
    const host = u.hostname.toLowerCase();
    const initialHost = origin.hostname.toLowerCase();
    const isICloudHost = (h: string) => h === "caldav.icloud.com" || /^p[0-9]+-caldav\.icloud\.com$/.test(h);
    if (isICloudHost(initialHost)) {
      if (!isICloudHost(host) || (u.port && u.port !== "443")) return null;
    } else if (u.origin !== origin.origin) {
      return null;
    }
    return u.toString();
  } catch { return null; }
}

/** Remove control characters and bound hostile external text before exposure. */
export function safeExternalText(value: unknown, max = 4096): string {
  const s = typeof value === "string" ? value : "";
  return s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/g, "�").slice(0, max);
}

/** Public errors contain no response body, server-supplied path, or credential. */
export function safeHttpError(method: string, status: number): string {
  return safeExternalText(method, 16) + " failed (HTTP " + (Number.isInteger(status) ? status : 0) + ")";
}
