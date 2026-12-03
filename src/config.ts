/**
 * Plugin configuration and secret resolution.
 */

import { constants, closeSync, fstatSync, openSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { CalDavError } from "./errors.js";
import { isValidTimeZone } from "./ical/tz.js";

export interface SecretRef {
  source: "env" | "file";
  provider: string;
  id: string;
}

export interface RawPluginConfig {
  appleId?: string;
  appPassword?: string | SecretRef;
  timezone?: string;
  serverUrl?: string;
  calendars?: string[];
  readOnly?: boolean;
}

export interface ResolvedConfig {
  appleId: string;
  appPassword: string;
  timezone: string;
  serverUrl: string;
  calendars: string[];
  readOnly: boolean;
}

export const DEFAULT_SERVER_URL = "https://caldav.icloud.com";

export function isSecretRef(value: unknown): value is SecretRef {
  if (!value || typeof value !== "object") return false;
  const ref = value as Record<string, unknown>;
  return (ref.source === "env" || ref.source === "file") && typeof ref.provider === "string" && typeof ref.id === "string" && ref.id.length > 0;
}

/** RFC 6901 JSON pointer lookup. */
export function jsonPointer(doc: unknown, pointer: string): unknown {
  if (!pointer) return doc;
  const parts = pointer
    .replace(/^\//, "")
    .split("/")
    .map((p) => p.replace(/~1/g, "/").replace(/~0/g, "~"));
  let cur: unknown = doc;
  for (const p of parts) {
    if (cur == null || typeof cur !== "object" || !Object.prototype.hasOwnProperty.call(cur, p)) return undefined;
    cur = (cur as Record<string, unknown>)[p];
  }
  return cur;
}

export function resolveSecretRef(ref: SecretRef, secretsPath = join(homedir(), ".openclaw", "secrets.json")): string | undefined {
  switch (ref.source) {
    case "env":
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(ref.id)) return undefined;
      return process.env[ref.id] || undefined;
    case "file": {
      if (ref.provider !== "secrets" || !ref.id.startsWith("/")) return undefined;
      try {
        const fd = openSync(secretsPath, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
        try {
          const st = fstatSync(fd);
          const uid = typeof process.getuid === "function" ? process.getuid() : undefined;
          if (!st.isFile() || (st.mode & 0o077) !== 0 || (uid !== undefined && st.uid !== uid) || st.size > 1024 * 1024) return undefined;
          const doc = JSON.parse(readFileSync(fd, "utf8"));
          const v = jsonPointer(doc, ref.id);
          return typeof v === "string" && v ? v : undefined;
        } finally { closeSync(fd); }
      } catch {
        return undefined;
      }
    }
    default:
      return undefined;
  }
}

/** Expand a single "${VAR}" reference; plain strings pass through. */
function expandEnv(value: string): string {
  const m = /^\$\{([A-Za-z_][A-Za-z0-9_]*)\}$/.exec(value.trim());
  return m ? process.env[m[1]] ?? "" : value;
}

function resolveSecretValue(value: string | SecretRef | undefined, envFallback: string): string | undefined {
  if (isSecretRef(value)) {
    const r = resolveSecretRef(value);
    if (r) return r;
  } else if (typeof value === "string" && value.trim()) {
    const v = expandEnv(value);
    if (v) return v;
  }
  return process.env[envFallback] || undefined;
}

export function resolveConfig(raw: RawPluginConfig | undefined, env: NodeJS.ProcessEnv = process.env): ResolvedConfig {
  const appleId = (typeof raw?.appleId === "string" && expandEnv(raw.appleId)) || env.ICLOUD_APPLE_ID || "";
  const appPassword = resolveSecretValue(raw?.appPassword, "ICLOUD_APP_PASSWORD") ?? "";
  if (!appleId) throw new CalDavError("not_configured", "appleId is not configured (set plugin config appleId or ICLOUD_APPLE_ID)");
  if (!appPassword) throw new CalDavError("not_configured", "appPassword is not configured (set plugin config appPassword, a SecretRef, or ICLOUD_APP_PASSWORD)");

  let timezone: string;
  if (raw?.timezone?.trim()) {
    timezone = raw.timezone.trim();
    if (!isValidTimeZone(timezone)) throw new CalDavError("not_configured", `timezone "${timezone}" is not a valid IANA time zone`);
  } else {
    timezone = [env.TZ, Intl.DateTimeFormat().resolvedOptions().timeZone, "UTC"].find((t): t is string => !!t && isValidTimeZone(t)) ?? "UTC";
  }

  const serverUrl = raw?.serverUrl?.trim() || DEFAULT_SERVER_URL;
  try {
    new URL(serverUrl);
  } catch {
    throw new CalDavError("not_configured", `serverUrl "${serverUrl}" is not a valid URL`);
  }

  const calendars = Array.isArray(raw?.calendars) ? raw!.calendars.filter((c) => typeof c === "string" && c.trim()).map((c) => c.trim()) : [];
  return { appleId, appPassword, timezone, serverUrl, calendars, readOnly: raw?.readOnly === true };
}
