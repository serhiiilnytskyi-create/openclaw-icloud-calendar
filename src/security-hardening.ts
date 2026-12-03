/** Security boundaries proposed for Apple CalDAV transport/output. No secrets are logged. */
export function trustedRedirectTarget(raw: string, originRaw: string): string | null {
  try {
    const u = new URL(raw, originRaw);
    const origin = new URL(originRaw);
    if (u.protocol !== "https:" || u.username || u.password || (u.port && u.port !== "443")) return null;
    const host = u.hostname.toLowerCase();
    const appleHost = host === "caldav.icloud.com" || /^p[0-9]+-caldav\.icloud\.com$/.test(host);
    const validOrigin = origin.hostname.toLowerCase() === "caldav.icloud.com" || /^p[0-9]+-caldav\.icloud\.com$/.test(origin.hostname.toLowerCase());
    if (!appleHost || !validOrigin) return null;
    return u.toString();
  } catch { return null; }
}

/** Bound hostile server/calendar text before it reaches logs or tool errors. */
export function safeExternalText(value: unknown, max = 512): string {
  const s = typeof value === "string" ? value : "";
  return s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "�").slice(0, max);
}

/** Server response bodies are intentionally never included in public errors. */
export function safeHttpError(method: string, status: number): string {
  const verb = safeExternalText(method, 16);
  return verb + " failed (HTTP " + (Number.isInteger(status) ? status : 0) + ")";
}
