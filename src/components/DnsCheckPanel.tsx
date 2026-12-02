"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  RefreshCw,
  Check,
  X,
  Globe,
  Copy,
  Server,
  AlertTriangle,
  Clock,
  HelpCircle,
} from "lucide-react";

interface MxRecordCheck {
  exchange: string;
  priority: number;
  resolvedTo: string[];
  status: "match" | "conflict" | "unresolvable" | "unknown";
}

export interface DnsCheckResult {
  domain: string;
  publicIp: string | null;
  publicIpSource: "override" | "env" | "detected" | "none";
  checkedAt: string;
  hasMx: boolean;
  mx: MxRecordCheck[];
  apexAddresses: string[];
  ok: boolean;
  conflict: boolean;
  missing: boolean;
  error?: string;
}

interface DnsCheckPanelProps {
  domain: string;
  /** Caller-provided check endpoint (setup wizard or admin console). */
  check: (ip?: string) => Promise<DnsCheckResult>;
  autoRun?: boolean;
}

function CopyButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      title="Copy to clipboard"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          // clipboard unavailable
        }
      }}
      className="p-1 rounded text-[#5f6368] hover:text-[#0b57d0] hover:bg-[#e8f0fe] transition-colors cursor-pointer shrink-0"
    >
      {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
    </button>
  );
}

function StatusChip({ status }: { status: MxRecordCheck["status"] }) {
  const map: Record<MxRecordCheck["status"], { label: string; className: string }> = {
    match: {
      label: "Points here",
      className: "bg-emerald-50 text-emerald-700 border-emerald-200",
    },
    conflict: {
      label: "Points elsewhere",
      className: "bg-amber-50 text-amber-700 border-amber-200",
    },
    unresolvable: {
      label: "Does not resolve",
      className: "bg-red-50 text-[#b3261e] border-red-200",
    },
    unknown: {
      label: "Unknown (no server IP)",
      className: "bg-[#f1f3f4] text-[#5f6368] border-[#e1e5ea]",
    },
  };
  const { label, className } = map[status];
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border shrink-0 ${className}`}
    >
      {label}
    </span>
  );
}

export function DnsCheckPanel({ domain, check, autoRun = true }: DnsCheckPanelProps) {
  const [result, setResult] = useState<DnsCheckResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [requestError, setRequestError] = useState("");
  const [ipDraft, setIpDraft] = useState("");

  const run = useCallback(
    async (ip?: string) => {
      setBusy(true);
      setRequestError("");
      try {
        const data = await check(ip || undefined);
        setResult(data);
        if (!ipDraft && data.publicIp) {
          setIpDraft(data.publicIp);
        }
      } catch {
        setRequestError("Could not run the DNS check. Try again.");
      } finally {
        setBusy(false);
      }
    },
    [check, ipDraft]
  );

  useEffect(() => {
    if (autoRun && domain) {
      run();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [domain]);

  const suggestionRecords = [
    { host: domain, type: "MX", value: `10 ${domain}` },
    { host: domain, type: "A", value: ipDraft || "<your server IP>" },
  ];

  return (
    <div className="rounded-2xl border border-[#e1e5ea] bg-[#f8fafd] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#1f1f1f]">
          <Globe className="w-4 h-4 text-[#0b57d0]" />
          DNS check — {domain || "no domain entered"}
        </div>
        <button
          type="button"
          onClick={() => run(ipDraft || undefined)}
          disabled={busy || !domain}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#dadce0] bg-white hover:bg-[#f1f3f4] disabled:opacity-60 text-[11px] font-medium text-[#3c4043] cursor-pointer"
        >
          <RefreshCw className={`w-3 h-3 ${busy ? "animate-spin" : ""}`} />
          <span>{busy ? "Checking..." : "Re-check"}</span>
        </button>
      </div>

      {/* Server IP row */}
      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#444746]">
        <Server className="w-3.5 h-3.5 text-[#5f6368] shrink-0" />
        <span className="font-medium">This server&apos;s public IP:</span>
        <input
          type="text"
          value={ipDraft}
          onChange={(e) => setIpDraft(e.target.value)}
          onBlur={() => {
            if (ipDraft && ipDraft !== result?.publicIp) {
              run(ipDraft);
            }
          }}
          placeholder="detecting..."
          className="w-36 px-2.5 py-1.5 rounded-lg border border-[#dadce0] bg-white text-[11px] font-mono text-[#1f1f1f] placeholder-[#8e918f] focus:outline-none focus:border-[#0b57d0]"
        />
        {result?.publicIpSource === "detected" && (
          <span className="text-[10px] text-[#5f6368]">auto-detected — correct it if the host is behind NAT/port-forwarding</span>
        )}
      </div>

      {requestError && (
        <p className="text-[11px] text-[#b3261e]">{requestError}</p>
      )}
      {result?.error && (
        <p className="text-[11px] text-[#b3261e]">{result.error}</p>
      )}

      {/* Found MX records */}
      {result && result.hasMx && (
        <div className="space-y-1.5">
          {result.mx.map((record) => (
            <div
              key={`${record.priority}-${record.exchange}`}
              className="flex items-center justify-between gap-2 bg-white border border-[#e1e5ea] rounded-xl px-3 py-2"
            >
              <div className="min-w-0 font-mono text-[11px] text-[#1f1f1f]">
                <span className="text-[#5f6368]">MX {record.priority}</span>{" "}
                {record.exchange}
                <span className="text-[#5f6368]">
                  {" "}
                  → {record.resolvedTo.join(", ") || "no A/AAAA record"}
                </span>
              </div>
              <StatusChip status={record.status} />
            </div>
          ))}
        </div>
      )}

      {/* What the records should be — shown in every not-ok state */}
      {result && !result.ok && !result.error && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-[11px] text-[#444746]">
            <Clock className="w-3.5 h-3.5 text-amber-600" />
            <span>
              {result.missing
                ? "No MX records found yet. Add these at your DNS provider (then re-check — propagation can take minutes to hours):"
                : "Set these records at your DNS provider so mail for this domain reaches this server:"}
            </span>
          </div>
          {suggestionRecords.map((record) => (
            <div
              key={`${record.type}-${record.host}`}
              className="flex items-center justify-between gap-2 bg-white border border-[#e1e5ea] rounded-xl px-3 py-2"
            >
              <div className="min-w-0 font-mono text-[11px] text-[#1f1f1f] truncate">
                <span className="text-[#5f6368]">{record.type}</span>{" "}
                {record.host} <span className="text-[#5f6368]">→</span>{" "}
                {record.value}
              </div>
              <CopyButton value={`${record.host} ${record.type} ${record.value}`} />
            </div>
          ))}
          <p className="text-[10px] text-[#5f6368] leading-relaxed">
            If this domain&apos;s apex is proxied for the web (e.g. Cloudflare
            orange cloud), SMTP can&apos;t pass through the proxy — add a
            DNS-only A record for a dedicated host (e.g.{" "}
            <code className="font-mono">mail.{domain}</code>) and point the MX
            there instead.
          </p>
        </div>
      )}

      {/* Summary states */}
      {result && result.ok && (
        <div className="flex items-center gap-2 text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
          <Check className="w-3.5 h-3.5 shrink-0" />
          <span>
            All set — mail for <strong>{domain}</strong> routes to this server.
          </span>
        </div>
      )}
      {result && result.conflict && (
        <div className="flex items-start gap-2 text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>
            Records exist but point to another server. Update the MX/A records
            to this server&apos;s IP, or choose webhook delivery instead.
          </span>
        </div>
      )}
      {result && !result.ok && !result.conflict && !result.missing && !result.error && !result.hasMx && (
        <div className="flex items-center gap-2 text-[11px] text-[#5f6368]">
          <HelpCircle className="w-3.5 h-3.5" />
          <span>No MX records and no apex A record. You can continue and re-check later in Admin → Domain &amp; DNS.</span>
        </div>
      )}
    </div>
  );
}
