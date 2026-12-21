import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

// Guard for server-side requests to user-influenced URLs (project health
// probes). Same rules as the DevOS Domain Ownership Verification pattern
// (MaximusAI packages/domain-verification): https on 443 only, no
// credentials, no IP-literal hosts, and every resolved address must be
// public. Note: fetch() re-resolves the host, so a DNS answer that changes
// between this check and the request is not caught; callers only send a
// bodyless GET with redirects off and read nothing but the status.

function v4ToInt(ip: string): number {
  return ip.split(".").reduce((n, p) => n * 256 + Number(p), 0) >>> 0;
}

const BLOCKED_V4: [string, number][] = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
];

function blockedV4(ip: string): boolean {
  const a = v4ToInt(ip);
  return BLOCKED_V4.some(([net, prefix]) => {
    const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
    return ((a & mask) >>> 0) === ((v4ToInt(net) & mask) >>> 0);
  });
}

export function isBlockedAddress(ip: string): boolean {
  const kind = isIP(ip);
  if (kind === 4) return blockedV4(ip);
  if (kind !== 6) return true;
  const lower = ip.toLowerCase();
  const mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return blockedV4(mapped[1]!);
  if (lower === "::" || lower === "::1") return true;
  const first = parseInt(lower.split(":")[0] || "0", 16);
  if ((first & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
  if ((first & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  if ((first & 0xff00) === 0xff00) return true; // multicast
  if (lower.startsWith("2001:db8")) return true; // documentation
  if (lower.startsWith("64:ff9b:")) return true; // NAT64
  if (lower.startsWith("::")) return true; // other embedded-v4 forms
  return false;
}

export type PublicUrlCheck =
  | { ok: true; url: URL }
  | { ok: false; reason: string };

export async function checkPublicHttpsUrl(raw: string): Promise<PublicUrlCheck> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, reason: "not a valid URL" };
  }
  if (url.protocol !== "https:") return { ok: false, reason: "only https URLs are checked" };
  if (url.port && url.port !== "443") return { ok: false, reason: "only port 443 is checked" };
  if (url.username || url.password) return { ok: false, reason: "URL has credentials" };
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host)) return { ok: false, reason: "IP-address URLs are not checked" };
  let addrs: { address: string }[];
  try {
    addrs = await lookup(host, { all: true });
  } catch {
    return { ok: false, reason: `${host} does not resolve` };
  }
  if (addrs.length === 0) return { ok: false, reason: `${host} does not resolve` };
  const bad = addrs.find((a) => isBlockedAddress(a.address));
  if (bad) return { ok: false, reason: `${host} resolves to a non-public address` };
  return { ok: true, url };
}
