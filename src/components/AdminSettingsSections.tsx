"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  ShieldAlert,
  ShieldCheck,
  Server,
  AtSign,
  KeyRound,
  RefreshCw,
  Save,
  Globe,
  Database,
  Send,
  Webhook,
  Eye,
  EyeOff,
  Trash2,
} from "lucide-react";
import type { AuthMode, ReceiveMethod } from "@/lib/settings";
import type { DnsCheckResult } from "@/components/DnsCheckPanel";
import { DnsCheckPanel } from "@/components/DnsCheckPanel";

interface RuntimeConfigResponse {
  initialized: boolean;
  mailDomain: string;
  receiveMethod: ReceiveMethod;
  authMode: AuthMode;
  otpDomain: string;
  smtpConfigured: boolean;
  smtpHost: string | null;
  smtpFrom: string | null;
  smtpSource: "database" | "env" | "none";
  webhookSecretConfigured: boolean;
  adminPasswordEnvConfigured: boolean;
  cleanup?: {
    emptyTrashFreq: "hourly" | "daily" | "weekly" | "off";
    retentionDays: number;
  };
  envRuntime?: {
    envOnly: Array<{ key: string; value?: string; configured?: boolean; note: string }>;
    fallbacks: Array<{ key: string; value?: string | null; configured?: boolean; note: string }>;
  };
}

const MODE_OPTIONS: Array<{
  id: AuthMode;
  label: string;
  description: string;
  caution?: boolean;
}> = [
  {
    id: "otp",
    label: "Magic links (email OTP)",
    description: "6-digit code + one-click link delivered over SMTP.",
  },
  {
    id: "password",
    label: "Email & password",
    description: "Sign-in with accounts you create in the Users tab.",
  },
  {
    id: "open",
    label: "Open access",
    description: "No authentication. Anyone with the URL sees every mailbox.",
    caution: true,
  },
];

const FREQ_OPTIONS: Array<{
  id: "hourly" | "daily" | "weekly" | "off";
  label: string;
}> = [
  { id: "hourly", label: "Hourly" },
  { id: "daily", label: "Daily" },
  { id: "weekly", label: "Weekly" },
  { id: "off", label: "Off" },
];

/**
 * Shared config loading/saving for the per-section settings pages. The
 * /api/admin/settings PUT accepts partial payloads, so each section only
 * sends the fields it owns.
 */
function useAdminSettings() {
  const [config, setConfig] = useState<RuntimeConfigResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const loadConfig = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/settings");
      if (res.status === 401) {
        window.location.reload();
        return;
      }
      if (!res.ok) return;
      setConfig((await res.json()) as RuntimeConfigResponse);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  const flash = (message: string) => {
    setNotice(message);
    setTimeout(() => setNotice(""), 3000);
  };

  const save = useCallback(
    async (
      payload: Record<string, unknown>,
      message = "Settings saved"
    ): Promise<boolean> => {
      setSaving(true);
      setError("");
      try {
        const res = await fetch("/api/admin/settings", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Failed to save settings");
          return false;
        }
        flash(message);
        await loadConfig();
        return true;
      } catch {
        setError("Network error while saving settings");
        return false;
      } finally {
        setSaving(false);
      }
    },
    [loadConfig]
  );

  return { config, loading, saving, notice, error, setError, flash, loadConfig, save };
}

function SettingsBanners({ notice, error }: { notice: string; error: string }) {
  return (
    <>
      {notice && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-800">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-[#b3261e]">
          {error}
        </div>
      )}
    </>
  );
}

function SettingsSectionHeader({
  title,
  description,
  loading,
  saving,
  onRefresh,
  onSave,
}: {
  title: string;
  description: string;
  loading: boolean;
  saving?: boolean;
  onRefresh: () => void;
  onSave?: () => void;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div>
        <h2 className="text-lg font-semibold text-[#1f1f1f]">{title}</h2>
        <p className="text-xs text-[#444746] mt-0.5">{description}</p>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#dadce0] bg-white hover:bg-[#f8fafd] text-xs font-medium text-[#3c4043] cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
        {onSave && (
          <button
            type="button"
            onClick={onSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0b57d0] hover:bg-[#0842a0] disabled:opacity-60 text-white text-xs font-medium cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? "Saving..." : "Save Settings"}</span>
          </button>
        )}
      </div>
    </div>
  );
}

export function AdminSettingsDomainsSection() {
  const { config, loading, saving, notice, error, setError, flash, loadConfig, save } =
    useAdminSettings();
  const [draftDomain, setDraftDomain] = useState("");
  const [draftReceiveMethod, setDraftReceiveMethod] =
    useState<ReceiveMethod>("mx");

  // Webhook secret display state
  const [secretVisible, setSecretVisible] = useState(false);
  const [secretValue, setSecretValue] = useState<string | null>(null);
  const [secretBusy, setSecretBusy] = useState(false);

  useEffect(() => {
    if (!config) return;
    setDraftDomain(config.mailDomain);
    setDraftReceiveMethod(config.receiveMethod);
  }, [config]);

  const adminDnsCheck = useCallback(
    async (ip?: string): Promise<DnsCheckResult> => {
      const params = new URLSearchParams({ domain: draftDomain.trim() });
      if (ip) params.set("ip", ip);
      const res = await fetch(`/api/admin/settings/dns-check?${params.toString()}`);
      if (!res.ok) throw new Error("check failed");
      return res.json();
    },
    [draftDomain]
  );

  const handleSave = () =>
    save({ mailDomain: draftDomain.trim(), receiveMethod: draftReceiveMethod });

  const revealSecret = async () => {
    if (secretValue) {
      setSecretVisible((v) => !v);
      return;
    }
    setSecretBusy(true);
    try {
      const res = await fetch("/api/admin/settings/webhook-secret");
      if (!res.ok) {
        setError("Failed to load the webhook secret");
        return;
      }
      const data = await res.json();
      setSecretValue(data.secret || "");
      setSecretVisible(true);
    } catch {
      setError("Network error while loading the webhook secret");
    } finally {
      setSecretBusy(false);
    }
  };

  const regenerateSecret = async () => {
    const ok = await save(
      { regenerateWebhookSecret: true },
      "Webhook secret regenerated — update your webhook provider"
    );
    if (ok) {
      setSecretValue(null);
      setSecretVisible(false);
    }
  };

  if (loading && !config) {
    return (
      <div className="py-10 text-center text-xs text-[#5f6368]">
        Loading settings...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <SettingsSectionHeader
        title="Domain & DNS"
        description="Mail domain and how inbound mail arrives. These values are stored in the database and win over environment fallbacks."
        loading={loading}
        saving={saving}
        onRefresh={loadConfig}
        onSave={handleSave}
      />
      <SettingsBanners notice={notice} error={error} />

      <div className="bg-white rounded-2xl border border-[#e1e5ea] p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#1f1f1f]">
          <Globe className="w-4 h-4 text-[#0b57d0]" />
          Domain &amp; DNS
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={draftDomain}
            onChange={(e) => setDraftDomain(e.target.value)}
            className="w-64 px-3 py-2.5 text-xs rounded-xl border border-[#747775] text-[#1f1f1f] focus:outline-none focus:border-[#0b57d0]"
          />
          <div className="flex rounded-full border border-[#dadce0] overflow-hidden">
            {(["mx", "webhook"] as ReceiveMethod[]).map((method) => (
              <button
                key={method}
                type="button"
                onClick={() => setDraftReceiveMethod(method)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-[11px] font-medium transition-colors cursor-pointer ${
                  draftReceiveMethod === method
                    ? "bg-[#e8f0fe] text-[#0b57d0]"
                    : "bg-white text-[#5f6368] hover:bg-[#f8fafd]"
                }`}
              >
                {method === "mx" ? (
                  <Globe className="w-3 h-3" />
                ) : (
                  <Webhook className="w-3 h-3" />
                )}
                {method === "mx" ? "MX (SMTP)" : "Webhook"}
              </button>
            ))}
          </div>
        </div>
        <p className="text-[11px] text-[#5f6368] leading-relaxed">
          Changing the domain affects persona addresses, magic-link emails and
          the URL suffix in the UI. Existing mail stays in its original
          mailboxes.
        </p>

        {draftReceiveMethod === "mx" ? (
          <DnsCheckPanel domain={draftDomain.trim()} check={adminDnsCheck} />
        ) : (
          <div className="rounded-2xl border border-[#e1e5ea] bg-[#f8fafd] p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#1f1f1f]">
              <Webhook className="w-4 h-4 text-[#0b57d0]" />
              Webhook ingestion
            </div>
            <div className="flex items-center justify-between gap-2 bg-white border border-[#e1e5ea] rounded-xl px-3 py-2">
              <code className="font-mono text-[11px] text-[#1f1f1f] truncate">
                POST {typeof window !== "undefined" ? window.location.origin : ""}/api/inbound
              </code>
            </div>
            <div className="flex items-center justify-between gap-2 bg-white border border-[#e1e5ea] rounded-xl px-3 py-2">
              <div className="flex items-center gap-2 min-w-0">
                <code className="font-mono text-[11px] text-[#1f1f1f] truncate">
                  {config?.webhookSecretConfigured
                    ? secretVisible && secretValue
                      ? secretValue
                      : "••••••••••••••••••••••••••••••••••"
                    : "Not configured"}
                </code>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  title="Reveal secret"
                  onClick={revealSecret}
                  className="p-1 rounded text-[#5f6368] hover:text-[#0b57d0] hover:bg-[#e8f0fe] cursor-pointer"
                >
                  {secretVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  title="Regenerate secret"
                  onClick={regenerateSecret}
                  disabled={secretBusy}
                  className="p-1 rounded text-[#5f6368] hover:text-[#0b57d0] hover:bg-[#e8f0fe] disabled:opacity-60 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${secretBusy ? "animate-spin" : ""}`} />
                </button>
              </div>
            </div>
            <p className="text-[11px] text-[#5f6368] leading-relaxed">
              Providers authenticate with the{" "}
              <code className="font-mono">x-webhook-secret</code> header.
              Regenerating invalidates the old secret immediately — update
              SendGrid/Mailgun/Cloudflare right after. See docs/api.md.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export function AdminSettingsAuthenticationSection() {
  const { config, loading, saving, notice, error, loadConfig, save } =
    useAdminSettings();
  const [draftMode, setDraftMode] = useState<AuthMode>("otp");
  const [draftOtpDomain, setDraftOtpDomain] = useState("");

  useEffect(() => {
    if (!config) return;
    setDraftMode(config.authMode);
    setDraftOtpDomain(config.otpDomain || "");
  }, [config]);

  const handleSave = () =>
    save({ authMode: draftMode, otpDomain: draftOtpDomain });

  if (loading && !config) {
    return (
      <div className="py-10 text-center text-xs text-[#5f6368]">
        Loading settings...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <SettingsSectionHeader
        title="Authentication mode"
        description="How people sign in to the mail UI. Stored in the database and wins over environment fallbacks."
        loading={loading}
        saving={saving}
        onRefresh={loadConfig}
        onSave={handleSave}
      />
      <SettingsBanners notice={notice} error={error} />

      <div className="bg-white rounded-2xl border border-[#e1e5ea] p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#1f1f1f]">
          <KeyRound className="w-4 h-4 text-[#0b57d0]" />
          Authentication mode
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {MODE_OPTIONS.map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => setDraftMode(option.id)}
              className={`text-left rounded-xl border p-3.5 transition-all cursor-pointer ${
                draftMode === option.id
                  ? "border-[#0b57d0] ring-1 ring-[#0b57d0] bg-[#f8fafd]"
                  : "border-[#e1e5ea] hover:border-[#747775] bg-white"
              }`}
            >
              <div className="flex items-center gap-1.5 mb-1">
                {option.caution ? (
                  <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
                ) : (
                  <ShieldCheck className="w-3.5 h-3.5 text-[#0b57d0]" />
                )}
                <span className="text-xs font-semibold text-[#1f1f1f]">
                  {option.label}
                </span>
              </div>
              <p className="text-[11px] text-[#444746] leading-relaxed">
                {option.description}
              </p>
            </button>
          ))}
        </div>

        {draftMode === "open" && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 leading-relaxed">
            <strong>Open access has no authentication.</strong> A visible
            warning banner will be shown to all users. Only use this for
            isolated or personal environments.
          </div>
        )}

        {draftMode === "otp" && (
          <div>
            <label className="block text-xs font-medium text-[#444746] mb-1.5">
              Allowed email domain (optional)
            </label>
            <div className="flex items-center rounded-xl border border-[#747775] bg-white overflow-hidden max-w-sm">
              <Globe className="w-4 h-4 text-[#5f6368] ml-3.5 shrink-0" />
              <span className="pl-2 pr-1 py-2.5 text-xs text-[#444746] font-mono select-none">
                @
              </span>
              <input
                type="text"
                value={draftOtpDomain}
                onChange={(e) => setDraftOtpDomain(e.target.value)}
                placeholder="example.com — or manage per-user in the Users tab"
                className="w-full px-2 py-2.5 text-xs text-[#1f1f1f] placeholder-[#8e918f] focus:outline-none bg-transparent"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function AdminSettingsSmtpSection() {
  const { config, loading, saving, notice, error, setError, flash, loadConfig, save } =
    useAdminSettings();
  const [draftSmtpHost, setDraftSmtpHost] = useState("");
  const [draftSmtpPort, setDraftSmtpPort] = useState("587");
  const [draftSmtpSecure, setDraftSmtpSecure] = useState(false);
  const [draftSmtpUser, setDraftSmtpUser] = useState("");
  const [draftSmtpPass, setDraftSmtpPass] = useState("");
  const [draftSmtpFrom, setDraftSmtpFrom] = useState("");
  const [draftSmtpTestRecipient, setDraftSmtpTestRecipient] = useState("");
  const [testingSmtp, setTestingSmtp] = useState(false);

  useEffect(() => {
    if (!config) return;
    setDraftSmtpHost(config.smtpHost || "");
    setDraftSmtpPort(config.smtpHost ? "" : "587");
    setDraftSmtpFrom(config.smtpFrom || "");
  }, [config]);

  const smtpIsEnv = config?.smtpSource === "env";

  const handleSave = async () => {
    const smtpUpdate: Record<string, unknown> = {};
    if (draftSmtpHost.trim()) {
      smtpUpdate.host = draftSmtpHost.trim();
      if (draftSmtpPort.trim()) smtpUpdate.port = Number(draftSmtpPort) || 587;
      smtpUpdate.secure = draftSmtpSecure;
      smtpUpdate.user = draftSmtpUser.trim();
      if (draftSmtpPass) smtpUpdate.pass = draftSmtpPass;
      if (draftSmtpFrom.trim()) smtpUpdate.from = draftSmtpFrom.trim();
    } else if (config?.smtpSource === "database") {
      smtpUpdate.host = null; // clear DB-stored config
    }
    await save({ smtp: smtpUpdate });
  };

  const handleTestSmtp = async () => {
    setTestingSmtp(true);
    setError("");
    try {
      // Save the draft SMTP config first — testing unsaved fields always
      // reported "SMTP is not configured" no matter what was typed.
      if (draftSmtpHost.trim()) {
        const ok = await save(
          {
            smtp: {
              host: draftSmtpHost.trim(),
              ...(draftSmtpPort.trim()
                ? { port: Number(draftSmtpPort) || 587 }
                : {}),
              secure: draftSmtpSecure,
              user: draftSmtpUser.trim(),
              ...(draftSmtpPass ? { pass: draftSmtpPass } : {}),
              ...(draftSmtpFrom.trim() ? { from: draftSmtpFrom.trim() } : {}),
            },
          },
          "SMTP settings saved"
        );
        if (!ok) return;
      }
      const res = await fetch("/api/admin/settings/test-smtp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: draftSmtpTestRecipient.trim() || undefined }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(`SMTP test failed: ${data.error || "unknown error"}`);
        return;
      }
      flash(
        data.mode === "send"
          ? `Test email sent to ${draftSmtpTestRecipient.trim()}`
          : "SMTP connection OK"
      );
    } catch {
      setError("Network error while testing SMTP");
    } finally {
      setTestingSmtp(false);
    }
  };

  if (loading && !config) {
    return (
      <div className="py-10 text-center text-xs text-[#5f6368]">
        Loading settings...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <SettingsSectionHeader
        title="SMTP"
        description="Outgoing relay used for magic-link delivery. Stored in the database and wins over environment fallbacks."
        loading={loading}
        saving={saving}
        onRefresh={loadConfig}
        onSave={handleSave}
      />
      <SettingsBanners notice={notice} error={error} />

      <div className="bg-white rounded-2xl border border-[#e1e5ea] p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#1f1f1f]">
            <Server className="w-4 h-4 text-[#0b57d0]" />
            SMTP (magic-link delivery)
          </div>
          <span
            className={`inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-semibold border ${
              smtpIsEnv
                ? "bg-[#e8f0fe] text-[#0b57d0] border-[#d3e3fd]"
                : config?.smtpConfigured
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : "bg-[#f1f3f4] text-[#5f6368] border-[#e1e5ea]"
            }`}
          >
            {smtpIsEnv
              ? "Configured via environment"
              : config?.smtpConfigured
                ? "Configured"
                : "Not configured"}
          </span>
        </div>

        {smtpIsEnv ? (
          <p className="text-xs text-[#444746] leading-relaxed">
            SMTP is currently provided by the{" "}
            <code className="font-mono">SMTP_*</code> environment variables (
            <code className="font-mono">{config?.smtpHost}</code>). Clear them
            to configure the relay here instead.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={draftSmtpHost}
                onChange={(e) => setDraftSmtpHost(e.target.value)}
                placeholder="smtp.example.com"
                className="sm:col-span-2 w-full px-3 py-2.5 text-xs rounded-xl border border-[#747775] text-[#1f1f1f] placeholder-[#8e918f] focus:outline-none focus:border-[#0b57d0]"
              />
              <input
                type="number"
                value={draftSmtpPort}
                onChange={(e) => setDraftSmtpPort(e.target.value)}
                placeholder="Port"
                className="w-full px-3 py-2.5 text-xs rounded-xl border border-[#747775] text-[#1f1f1f] placeholder-[#8e918f] focus:outline-none focus:border-[#0b57d0]"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={draftSmtpUser}
                onChange={(e) => setDraftSmtpUser(e.target.value)}
                placeholder="SMTP username (optional)"
                className="w-full px-3 py-2.5 text-xs rounded-xl border border-[#747775] text-[#1f1f1f] placeholder-[#8e918f] focus:outline-none focus:border-[#0b57d0]"
              />
              <input
                type="password"
                value={draftSmtpPass}
                onChange={(e) => setDraftSmtpPass(e.target.value)}
                placeholder="SMTP password (leave blank to keep)"
                className="w-full px-3 py-2.5 text-xs rounded-xl border border-[#747775] text-[#1f1f1f] placeholder-[#8e918f] focus:outline-none focus:border-[#0b57d0]"
              />
            </div>
            <div className="flex items-center rounded-xl border border-[#747775] bg-white overflow-hidden">
              <AtSign className="w-4 h-4 text-[#5f6368] ml-3.5 shrink-0" />
              <input
                type="text"
                value={draftSmtpFrom}
                onChange={(e) => setDraftSmtpFrom(e.target.value)}
                placeholder={`From address, e.g. inbxr@${config?.mailDomain || ""}`}
                className="w-full px-3 py-2.5 text-xs text-[#1f1f1f] placeholder-[#8e918f] focus:outline-none bg-transparent"
              />
            </div>
            <label className="inline-flex items-center gap-2 text-[11px] text-[#444746] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={draftSmtpSecure}
                onChange={(e) => setDraftSmtpSecure(e.target.checked)}
                className="rounded border-[#747775] text-[#0b57d0] focus:ring-[#0b57d0]"
              />
              Use implicit TLS/SSL (port 465)
            </label>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <input
                type="email"
                value={draftSmtpTestRecipient}
                onChange={(e) => setDraftSmtpTestRecipient(e.target.value)}
                placeholder="Send test to (optional)"
                className="w-56 px-3 py-2 text-xs rounded-full border border-[#dadce0] text-[#1f1f1f] placeholder-[#8e918f] focus:outline-none focus:border-[#0b57d0]"
              />
              <button
                type="button"
                onClick={handleTestSmtp}
                disabled={testingSmtp}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#dadce0] bg-white hover:bg-[#f8fafd] disabled:opacity-60 text-xs font-medium text-[#3c4043] cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{testingSmtp ? "Testing..." : "Test"}</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export function AdminSettingsCleanupSection() {
  const { config, loading, saving, notice, error, loadConfig, save } =
    useAdminSettings();
  const [draftTrashFreq, setDraftTrashFreq] = useState<
    "hourly" | "daily" | "weekly" | "off"
  >("daily");
  const [draftRetentionDays, setDraftRetentionDays] = useState("30");

  useEffect(() => {
    if (!config) return;
    setDraftTrashFreq(config.cleanup?.emptyTrashFreq ?? "daily");
    setDraftRetentionDays(
      config.cleanup ? String(config.cleanup.retentionDays) : "30"
    );
  }, [config]);

  const handleSave = () =>
    save({
      cleanup: {
        emptyTrashFreq: draftTrashFreq,
        retentionDays:
          draftRetentionDays.trim() === "" ? null : Number(draftRetentionDays),
      },
    });

  if (loading && !config) {
    return (
      <div className="py-10 text-center text-xs text-[#5f6368]">
        Loading settings...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <SettingsSectionHeader
        title="Mailbox cleanup"
        description="Automatic Trash emptying and retention. Stored in the database and wins over environment fallbacks."
        loading={loading}
        saving={saving}
        onRefresh={loadConfig}
        onSave={handleSave}
      />
      <SettingsBanners notice={notice} error={error} />

      <div className="bg-white rounded-2xl border border-[#e1e5ea] p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#1f1f1f]">
          <Trash2 className="w-4 h-4 text-[#0b57d0]" />
          Mailbox cleanup
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-[#444746]">Empty Deleted Items</span>
          <div className="flex rounded-full border border-[#dadce0] overflow-hidden">
            {FREQ_OPTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => setDraftTrashFreq(option.id)}
                className={`px-3.5 py-2 text-[11px] font-medium transition-colors cursor-pointer ${
                  draftTrashFreq === option.id
                    ? "bg-[#e8f0fe] text-[#0b57d0]"
                    : "bg-white text-[#5f6368] hover:bg-[#f8fafd]"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
          <span className="text-xs text-[#444746]">— empties Trash</span>
        </div>
        <p className="text-[11px] text-[#5f6368] leading-relaxed">
          Checked by the hourly background sweep. Everything in Trash is
          permanently deleted when the schedule fires — starred mail included.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs text-[#444746]" htmlFor="retention-days">
            Retention window
          </label>
          <input
            id="retention-days"
            type="number"
            min={0}
            step={1}
            value={draftRetentionDays}
            onChange={(e) => setDraftRetentionDays(e.target.value)}
            className="w-20 px-3 py-2 text-xs rounded-xl border border-[#747775] text-[#1f1f1f] focus:outline-none focus:border-[#0b57d0]"
          />
          <span className="text-xs text-[#444746]">days</span>
        </div>
        <p className="text-[11px] text-[#5f6368] leading-relaxed">
          Non-starred mail older than this (by received date) is moved to
          Trash, then deleted at the next Trash emptying. <strong>0</strong>{" "}
          disables the retention window; starred mail is never auto-trashed.
        </p>
      </div>
    </div>
  );
}

export function AdminSettingsRuntimeSection() {
  const { config, loading, loadConfig } = useAdminSettings();

  if (loading && !config) {
    return (
      <div className="py-10 text-center text-xs text-[#5f6368]">
        Loading settings...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <SettingsSectionHeader
        title="Runtime variables & secrets"
        description="What the environment currently provides (read-only — set these in your .env / docker-compose)."
        loading={loading}
        onRefresh={loadConfig}
      />

      <div className="bg-white rounded-2xl border border-[#e1e5ea] p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#1f1f1f]">
          <Database className="w-4 h-4 text-[#0b57d0]" />
          Runtime variables &amp; secrets
        </div>
        <p className="text-[11px] text-[#5f6368] leading-relaxed">
          What the environment currently provides (read-only — set these in
          your <code className="font-mono">.env</code> / docker-compose).
          Secrets are never displayed, only whether they are configured.
        </p>

        {config?.envRuntime ? (
          <div className="space-y-4">
            {/* Environment-only */}
            <div>
              <div className="text-[11px] font-semibold text-[#1f1f1f] uppercase tracking-wider mb-1.5">
                Environment-only
              </div>
              <div className="divide-y divide-[#f1f3f4]">
                {config.envRuntime.envOnly.map((row) => (
                  <div key={row.key} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                    <code className="font-mono text-[11px] text-[#1f1f1f] w-40 shrink-0">{row.key}</code>
                    {row.configured !== undefined ? (
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                          row.configured
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-[#f1f3f4] text-[#5f6368] border-[#e1e5ea]"
                        }`}
                      >
                        {row.configured ? "configured (hidden)" : "not set"}
                      </span>
                    ) : (
                      <code className="font-mono text-[11px] text-[#0b57d0]">{row.value}</code>
                    )}
                    <span className="text-[11px] text-[#5f6368]">{row.note}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Bootstrap fallbacks */}
            <div>
              <div className="text-[11px] font-semibold text-[#1f1f1f] uppercase tracking-wider mb-1.5">
                Bootstrap fallbacks — database wins once set
              </div>
              <div className="divide-y divide-[#f1f3f4]">
                {config.envRuntime.fallbacks.map((row) => (
                  <div key={row.key} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                    <code className="font-mono text-[11px] text-[#1f1f1f] w-40 shrink-0">{row.key}</code>
                    {row.configured !== undefined ? (
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                          row.configured
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-[#f1f3f4] text-[#5f6368] border-[#e1e5ea]"
                        }`}
                      >
                        {row.configured ? "configured (hidden)" : "not set"}
                      </span>
                    ) : row.value ? (
                      <code className="font-mono text-[11px] text-[#0b57d0]">{row.value}</code>
                    ) : (
                      <span className="text-[11px] text-[#8e918f]">not set</span>
                    )}
                    <span className="text-[11px] text-[#5f6368]">{row.note}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="text-[11px] text-[#5f6368]">Loading environment state...</div>
        )}

        <p className="text-[11px] text-[#5f6368] leading-relaxed pt-1">
          Health check:{" "}
          <code className="font-mono text-[#0b57d0]">/api/health</code> ·
          To wipe everything and start over, run{" "}
          <code className="font-mono text-[#0b57d0]">npm run reset</code> on
          the host (or{" "}
          <code className="font-mono text-[#0b57d0]">
            docker compose exec inbxr npm run reset
          </code>
          ) — see docs/deployment.md.
        </p>
      </div>
    </div>
  );
}
