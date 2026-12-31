import os from "node:os";

const LOOPBACK_HOSTS = ["localhost", "127.0.0.1", "[::1]"];
const PORT_SUFFIX = /^:\d{1,5}$/;

export function hostnameFromHostHeader(host: string | undefined): string | null {
  if (!host) return null;
  const value = host.trim().toLowerCase();

  let name: string;
  let rest: string;
  if (value.startsWith("[")) {
    const end = value.indexOf("]");
    if (end < 0) return null;
    name = value.slice(0, end + 1);
    rest = value.slice(end + 1);
  } else {
    const colon = value.indexOf(":");
    name = colon < 0 ? value : value.slice(0, colon);
    rest = colon < 0 ? "" : value.slice(colon);
  }

  if (name === "" || (rest !== "" && !PORT_SUFFIX.test(rest))) return null;
  return name;
}

export const INTERFACE_HOSTS_CACHE_TTL_MS = 5000;

let cachedInterfaceHosts: { hosts: string[]; expiresAt: number } | null = null;

export function clearInterfaceHostsCache(): void {
  cachedInterfaceHosts = null;
}

export function localInterfaceHosts(): string[] {
  const now = Date.now();
  if (cachedInterfaceHosts !== null && now < cachedInterfaceHosts.expiresAt) {
    return cachedInterfaceHosts.hosts;
  }
  const hosts: string[] = [];
  for (const addresses of Object.values(os.networkInterfaces())) {
    for (const address of addresses ?? []) {
      hosts.push(address.family === "IPv6" ? `[${address.address.toLowerCase()}]` : address.address);
    }
  }
  cachedInterfaceHosts = { hosts, expiresAt: now + INTERFACE_HOSTS_CACHE_TTL_MS };
  return hosts;
}

export function isAllowedHost(host: string | undefined, isAllowLan: boolean, interfaceHosts: () => string[] = localInterfaceHosts): boolean {
  const name = hostnameFromHostHeader(host);
  if (!name) return false;
  if (LOOPBACK_HOSTS.includes(name)) return true;
  return isAllowLan && interfaceHosts().includes(name);
}

export function isAllowedOrigin(origin: string | undefined, host: string | undefined, isCorsWildcard: boolean): boolean {
  if (origin === undefined || isCorsWildcard) return true;

  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") return false;
  return url.host === host?.trim().toLowerCase();
}
