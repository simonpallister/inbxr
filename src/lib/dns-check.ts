import dns from "node:dns/promises";

/**
 * DNS verification for the setup wizard and admin console.
 *
 * Runs on the server itself — the same network view the instance will have
 * when receiving mail — using node:dns (no external dependency).
 *
 * Note: this verifies *resolution*, which is the check we can perform from
 * inside the box. Whether port 25 is actually reachable end-to-end is
 * verified by the wizard's "go live" step (send a real email, watch it
 * arrive).
 */

export interface MxRecordCheck {
  exchange: string;
  priority: number;
  resolvedTo: string[];
  /** match = points at this server; conflict = points elsewhere. */
  status: "match" | "conflict" | "unresolvable" | "unknown";
}

export interface DnsCheckResult {
  domain: string;
  publicIp: string | null;
  publicIpSource: "override" | "env" | "detected" | "none";
  checkedAt: string;
  /** True when at least one MX record exists for the domain. */
  hasMx: boolean;
  mx: MxRecordCheck[];
  /** Apex A/AAAA records — some senders fall back to A when MX is absent. */
  apexAddresses: string[];
  /** All found records point at this server. */
  ok: boolean;
  /** Records exist but none point at this server. */
  conflict: boolean;
  /** No MX (and no usable apex A) records at all — likely propagation wait. */
  missing: boolean;
  error?: string;
}

const DNS_TIMEOUT_MS = 6_000;

function withTimeout<T>(promise: Promise<T>): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error("DNS lookup timed out")), DNS_TIMEOUT_MS)
    ),
  ]);
}

export async function detectPublicIp(): Promise<{
  ip: string | null;
  source: "env" | "detected" | "none";
}> {
  const envIp = (process.env.SERVER_PUBLIC_IP || "").trim();
  if (envIp) {
    return { ip: envIp, source: "env" };
  }
  try {
    const res = await fetch("https://api.ipify.org", {
      signal: AbortSignal.timeout(DNS_TIMEOUT_MS),
    });
    const ip = (await res.text()).trim();
    if (/^[0-9a-fA-F:.]+$/.test(ip)) {
      return { ip, source: "detected" };
    }
  } catch {
    // offline / blocked egress — caller falls back to manual entry
  }
  return { ip: null, source: "none" };
}

async function resolveAddresses(
  host: string
): Promise<string[]> {
  const results: string[] = [];
  const [v4, v6] = await Promise.allSettled([
    withTimeout(dns.resolve4(host)),
    withTimeout(dns.resolve6(host)),
  ]);
  if (v4.status === "fulfilled") results.push(...v4.value);
  if (v6.status === "fulfilled") results.push(...v6.value);
  return results;
}

export async function checkDomainDns(
  rawDomain: string,
  publicIpOverride?: string | null
): Promise<DnsCheckResult> {
  const domain = rawDomain
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^@/, "")
    .replace(/\/.*$/, "")
    .replace(/\.$/, "");

  const base: DnsCheckResult = {
    domain,
    publicIp: null,
    publicIpSource: "none",
    checkedAt: new Date().toISOString(),
    hasMx: false,
    mx: [],
    apexAddresses: [],
    ok: false,
    conflict: false,
    missing: false,
  };

  if (!domain || !domain.includes(".")) {
    return { ...base, error: "Enter a valid domain name" };
  }

  // Resolve the server's public IP (caller override > env > detection).
  let publicIp = publicIpOverride?.trim() || null;
  let ipSource: DnsCheckResult["publicIpSource"] = publicIp
    ? "override"
    : "none";
  if (!publicIp) {
    const detected = await detectPublicIp();
    publicIp = detected.ip;
    ipSource =
      detected.source === "env" ? "env" : detected.source === "detected" ? "detected" : "none";
  }

  let mx: Array<{ exchange: string; priority: number }> = [];
  try {
    mx = await withTimeout(dns.resolveMx(domain));
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code && code !== "ENODATA" && code !== "ENOTFOUND") {
      return {
        ...base,
        publicIp,
        publicIpSource: ipSource,
        error: `DNS lookup failed: ${code}`,
      };
    }
    // ENODATA/ENOTFOUND → no MX records (yet)
  }

  const mxChecks: MxRecordCheck[] = [];
  for (const record of mx.sort((a, b) => a.priority - b.priority)) {
    let resolvedTo: string[] = [];
    try {
      resolvedTo = await resolveAddresses(record.exchange);
    } catch {
      resolvedTo = [];
    }
    mxChecks.push({
      exchange: record.exchange.replace(/\.$/, ""),
      priority: record.priority,
      resolvedTo,
      status: !publicIp
        ? "unknown"
        : resolvedTo.includes(publicIp)
          ? "match"
          : resolvedTo.length === 0
            ? "unresolvable"
            : "conflict",
    });
  }

  let apexAddresses: string[] = [];
  try {
    apexAddresses = await resolveAddresses(domain);
  } catch {
    apexAddresses = [];
  }

  const hasMx = mxChecks.length > 0;
  const allMatch =
    hasMx && publicIp
      ? mxChecks.every((r) => r.status === "match")
      : false;
  const anyConflict = hasMx && mxChecks.some((r) => r.status === "conflict");

  return {
    ...base,
    publicIp,
    publicIpSource: ipSource,
    hasMx,
    mx: mxChecks,
    apexAddresses,
    ok: allMatch,
    conflict: anyConflict && !allMatch,
    missing: !hasMx && apexAddresses.length === 0,
  };
}
