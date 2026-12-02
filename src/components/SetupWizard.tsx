"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Mail,
  ArrowRight,
  ArrowLeft,
  Check,
  KeyRound,
  Lock,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  UserRound,
  AtSign,
  Server,
  PartyPopper,
  Globe,
  Webhook,
  Copy,
  RefreshCw,
  Send,
  Inbox,
  Radio,
} from "lucide-react";
import type { AuthMode, ReceiveMethod } from "@/lib/settings";
import type { DnsCheckResult } from "@/components/DnsCheckPanel";
import { DnsCheckPanel } from "@/components/DnsCheckPanel";

interface SetupWizardProps {
  mailDomain: string;
  /** Values from environment variables, pre-filling the wizard fields. */
  envDefaults?: {
    authMode?: AuthMode;
    receiveMethod?: ReceiveMethod;
    smtp?: {
      host: string;
      port: string;
      secure: boolean;
      user: string;
      pass: string;
      from: string;
    };
  };
}

interface SmtpDraft {
  host: string;
  port: string;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

const AUTH_MODE_CARDS: Array<{
  id: AuthMode;
  title: string;
  description: string;
  recommended?: boolean;
  caution?: boolean;
}> = [
  {
    id: "otp",
    title: "Magic links (email OTP)",
    description:
      "Users sign in with a 6-digit code or one-click link emailed via SMTP. Restrict by domain or an explicit allowlist managed in the admin console.",
    recommended: true,
  },
  {
    id: "password",
    title: "Email & password",
    description:
      "The admin creates accounts in the admin console (with passwords). No outbound email required.",
  },
  {
    id: "open",
    title: "Open access",
    description:
      "Anyone with the URL can view every mailbox. Only suitable for isolated or personal environments.",
    caution: true,
  },
];

type StepId = "routing" | "admin" | "auth" | "smtp-test" | "golive";

function generateSecret(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function SetupWizard({ mailDomain, envDefaults }: SetupWizardProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  // Step: routing
  const [domain, setDomain] = useState(mailDomain);
  const [receiveMethod, setReceiveMethod] = useState<ReceiveMethod>(
    envDefaults?.receiveMethod ?? "mx"
  );
  const [webhookSecret, setWebhookSecret] = useState(generateSecret);

  // Step: admin account
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [adminPasswordConfirm, setAdminPasswordConfirm] = useState("");

  // Step: auth mode
  const [authMode, setAuthMode] = useState<AuthMode>(
    envDefaults?.authMode ?? "otp"
  );
  const [otpDomain, setOtpDomain] = useState("");
  const [smtp, setSmtp] = useState<SmtpDraft>({
    host: envDefaults?.smtp?.host ?? "",
    port: envDefaults?.smtp?.port ?? "587",
    secure: envDefaults?.smtp?.secure ?? false,
    user: envDefaults?.smtp?.user ?? "",
    pass: envDefaults?.smtp?.pass ?? "",
    from: envDefaults?.smtp?.from ?? "",
  });
  const [testRecipient, setTestRecipient] = useState("");
  const [testResult, setTestResult] = useState<"idle" | "sending" | "sent" | "failed">("idle");
  const [testError, setTestError] = useState("");

  // Step: go-live
  const [liveStatus, setLiveStatus] = useState<"waiting" | "arrived">("waiting");
  const baselineRef = useRef<number | null>(null);

  const dnsCheck = useCallback(
    async (ip?: string): Promise<DnsCheckResult> => {
      const params = new URLSearchParams({ domain });
      if (ip) params.set("ip", ip);
      const res = await fetch(`/api/setup/dns-check?${params.toString()}`);
      if (!res.ok) throw new Error("check failed");
      return res.json();
    },
    [domain]
  );

  const showSmtpTestStep = authMode === "otp" && Boolean(smtp.host.trim());

  const steps: StepId[] = [
    "routing",
    "admin",
    "auth",
    ...(showSmtpTestStep ? (["smtp-test"] as StepId[]) : []),
    "golive",
  ];
  const currentStep = steps[Math.min(stepIndex, steps.length - 1)];
  const stepTitles: Record<StepId, string> = {
    routing: "Domain & mail routing",
    admin: "Create the admin account",
    auth: "Choose how people sign in",
    "smtp-test": "Test email delivery",
    golive: "Go live",
  };

  // Go-live polling: watch for the test email's arrival.
  useEffect(() => {
    if (currentStep !== "golive" || done) return;
    let cancelled = false;

    const poll = async () => {
      try {
        const since = baselineRef.current ?? 0;
        const res = await fetch(`/api/setup/inbound-status?since=${since}`);
        if (!res.ok) return;
        const data = await res.json();
        if (baselineRef.current === null) {
          baselineRef.current = Number(data.total || 0);
          return;
        }
        if (data.arrived && !cancelled) {
          setLiveStatus("arrived");
        }
      } catch {
        // ignore transient errors; next tick retries
      }
    };

    poll();
    const interval = setInterval(poll, 3000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [currentStep, done]);

  const inputClass = (hasError: boolean) =>
    `flex items-center rounded-xl border ${
      hasError
        ? "border-[#b3261e] ring-1 ring-[#b3261e]"
        : "border-[#747775] focus-within:border-[#0b57d0] focus-within:ring-1 focus-within:ring-[#0b57d0]"
    } bg-white overflow-hidden transition-all`;

  const validateDomain = (): boolean => {
    if (!domain.trim() || !domain.trim().includes(".")) {
      setError("Enter a valid domain name (e.g. yourdomain.com).");
      return false;
    }
    setError("");
    return true;
  };

  const handleTestSend = async () => {
    setTestResult("sending");
    setTestError("");
    try {
      const res = await fetch("/api/setup/test-smtp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: testRecipient.trim() || adminEmail.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTestResult("failed");
        setTestError(data.error || "Test send failed.");
        return;
      }
      setTestResult("sent");
    } catch {
      setTestResult("failed");
      setTestError("Network error while sending the test email.");
    }
  };

  const handleFinish = async () => {
    if (authMode === "otp" && smtp.host.trim() && smtp.from.trim() && !smtp.from.includes("@")) {
      setError("The From address must be an email address (e.g. inbxr@yourdomain.com).");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          adminEmail,
          adminPassword,
          authMode,
          otpDomain: authMode === "otp" ? otpDomain : "",
          mailDomain: domain.trim(),
          receiveMethod,
          webhookSecret: receiveMethod === "webhook" ? webhookSecret : undefined,
          smtp:
            authMode === "otp" && smtp.host.trim()
              ? {
                  host: smtp.host.trim(),
                  port: Number(smtp.port) || 587,
                  secure: smtp.secure,
                  user: smtp.user.trim(),
                  pass: smtp.pass,
                  from: smtp.from.trim(),
                }
              : undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Setup failed.");
        return;
      }

      setDone(true);
      setTimeout(() => {
        window.location.href = "/";
      }, 1800);
    } catch {
      setError("Network error while completing setup.");
    } finally {
      setBusy(false);
    }
  };

  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://your-domain";

  return (
    <div className="h-screen w-full bg-[#f0f4f9] flex flex-col items-center p-6 select-text overflow-y-auto">
      <div className="w-full max-w-lg my-auto space-y-4">
        <div className="flex items-center gap-2.5 select-none justify-center">
          <div className="w-10 h-10 rounded-xl bg-[#0b57d0] flex items-center justify-center shadow-xs">
            <Mail className="w-5 h-5 text-white" />
          </div>
          <span className="text-2xl font-semibold text-[#1f1f1f] tracking-tight">
            inbxr
          </span>
        </div>

        <div className="bg-white rounded-[28px] shadow-[0_2px_10px_rgba(0,0,0,0.06)] border border-[#e1e5ea] p-7 sm:p-8">
          {done ? (
            <div className="text-center py-6 space-y-3">
              <div className="w-14 h-14 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto">
                <PartyPopper className="w-6 h-6 text-emerald-600" />
              </div>
              <h2 className="text-xl font-semibold text-[#1f1f1f] tracking-tight">
                Setup complete
              </h2>
              <p className="text-xs text-[#444746] leading-relaxed">
                Your instance is configured and secured. Taking you to the
                sign-in screen...
              </p>
            </div>
          ) : (
            <>
              {/* Progress */}
              <div className="flex items-center gap-2 mb-6">
                {steps.map((step, i) => (
                  <React.Fragment key={step}>
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 ${
                        i < stepIndex
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : i === stepIndex
                            ? "bg-[#0b57d0] text-white"
                            : "bg-[#f1f3f4] text-[#5f6368]"
                      }`}
                    >
                      {i < stepIndex ? <Check className="w-3.5 h-3.5" /> : i + 1}
                    </div>
                    {i < steps.length - 1 && (
                      <div
                        className={`h-px flex-1 ${i < stepIndex ? "bg-emerald-200" : "bg-[#e1e5ea]"}`}
                      />
                    )}
                  </React.Fragment>
                ))}
              </div>

              <h2 className="text-xl font-semibold text-[#1f1f1f] tracking-tight">
                {stepTitles[currentStep]}
              </h2>

              {/* Step: Domain & mail routing */}
              {currentStep === "routing" && (
                <div className="space-y-4 mt-4">
                  <p className="text-xs text-[#444746] leading-relaxed">
                    Everything in inbxr is keyed to this domain: persona
                    addresses, the catch-all server, magic links and demo
                    URLs.
                  </p>
                  <div>
                    <label
                      htmlFor="setup-domain"
                      className="block text-xs font-medium text-[#444746] mb-2"
                    >
                      Mail domain
                    </label>
                    <div className={inputClass(false)}>
                      <AtSign className="w-4 h-4 text-[#5f6368] ml-3.5 shrink-0" />
                      <input
                        id="setup-domain"
                        type="text"
                        autoFocus
                        value={domain}
                        onChange={(e) => setDomain(e.target.value)}
                        placeholder="yourdomain.com"
                        className="w-full px-3.5 py-3 text-sm text-[#1f1f1f] placeholder-[#8e918f] focus:outline-none bg-transparent"
                      />
                    </div>
                  </div>

                  <div>
                    <p className="block text-xs font-medium text-[#444746] mb-2">
                      How will mail arrive?
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setReceiveMethod("mx")}
                        className={`text-left rounded-2xl border p-3.5 transition-all cursor-pointer ${
                          receiveMethod === "mx"
                            ? "border-[#0b57d0] ring-1 ring-[#0b57d0] bg-[#f8fafd]"
                            : "border-[#e1e5ea] hover:border-[#747775] bg-white"
                        }`}
                      >
                        <div className="flex items-center gap-1.5 mb-1">
                          <Radio className="w-3.5 h-3.5 text-[#0b57d0]" />
                          <span className="text-xs font-semibold text-[#1f1f1f]">
                            MX records (SMTP)
                          </span>
                        </div>
                        <p className="text-[11px] text-[#444746] leading-relaxed">
                          Point the domain&apos;s MX records at this server.
                          Real mail servers deliver straight to your inbox.
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => setReceiveMethod("webhook")}
                        className={`text-left rounded-2xl border p-3.5 transition-all cursor-pointer ${
                          receiveMethod === "webhook"
                            ? "border-[#0b57d0] ring-1 ring-[#0b57d0] bg-[#f8fafd]"
                            : "border-[#e1e5ea] hover:border-[#747775] bg-white"
                        }`}
                      >
                        <div className="flex items-center gap-1.5 mb-1">
                          <Webhook className="w-3.5 h-3.5 text-[#0b57d0]" />
                          <span className="text-xs font-semibold text-[#1f1f1f]">
                            Webhook forwarder
                          </span>
                        </div>
                        <p className="text-[11px] text-[#444746] leading-relaxed">
                          SendGrid Inbound Parse, Mailgun Routes or Cloudflare
                          Email Workers POST mail to this instance. No MX
                          records needed.
                        </p>
                      </button>
                    </div>
                  </div>

                  {receiveMethod === "mx" && (
                    <DnsCheckPanel
                      domain={domain.trim()}
                      check={dnsCheck}
                    />
                  )}

                  {receiveMethod === "webhook" && (
                    <div className="rounded-2xl border border-[#e1e5ea] bg-[#f8fafd] p-4 space-y-3">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#1f1f1f]">
                        <Webhook className="w-4 h-4 text-[#0b57d0]" />
                        Webhook endpoint &amp; secret
                      </div>
                      <div className="flex items-center justify-between gap-2 bg-white border border-[#e1e5ea] rounded-xl px-3 py-2">
                        <code className="font-mono text-[11px] text-[#1f1f1f] truncate">
                          POST {origin}/api/inbound
                        </code>
                        <CopyButton value={`${origin}/api/inbound`} />
                      </div>
                      <div className="flex items-center justify-between gap-2 bg-white border border-[#e1e5ea] rounded-xl px-3 py-2">
                        <code className="font-mono text-[11px] text-[#1f1f1f] truncate">
                          {webhookSecret}
                        </code>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            title="Regenerate secret"
                            onClick={() => setWebhookSecret(generateSecret())}
                            className="p-1 rounded text-[#5f6368] hover:text-[#0b57d0] hover:bg-[#e8f0fe] cursor-pointer"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                          </button>
                          <CopyButton value={webhookSecret} />
                        </div>
                      </div>
                      <details className="rounded-2xl border border-[#e1e5ea] bg-white overflow-hidden">
                        <summary className="flex items-center gap-2 px-4 py-3 text-xs font-semibold text-[#0b57d0] cursor-pointer select-none hover:bg-[#f8fafd]">
                          <Globe className="w-3.5 h-3.5" />
                          Step-by-step: configure Cloudflare Email Routing (suggested)
                        </summary>
                        <ol className="px-4 pb-3 -mt-1 space-y-2.5 text-[11px] text-[#444746] leading-relaxed list-decimal list-outside ml-4">
                          <li>
                            In Cloudflare → your zone (<code className="font-mono">{domain.trim() || "your domain"}</code>) →{" "}
                            <strong>Email → Email Routing</strong>: add a{" "}
                            <strong>destination address</strong> (any mailbox you
                            control) and click the verification link Cloudflare
                            sends — Email Routing won&apos;t activate until a
                            destination is verified. Then{" "}
                            <strong>enable Email Routing</strong>. Cloudflare
                            adds its MX records
                            (<code className="font-mono">route*.mx.cloudflare.net</code>)
                            automatically — leave DNS alone on this path.
                          </li>
                          <li>
                            <strong>Workers &amp; Pages → Create application →
                            Worker → Start with Hello World!</strong> (name it
                            e.g. <code className="font-mono">inbxr-ingest</code>,
                            then <strong>Deploy</strong>). Open the deployed
                            worker → <strong>Edit code</strong>, replace the
                            default code with this handler and{" "}
                            <strong>Deploy</strong> again:
                            <div className="relative mt-1.5">
                              <pre className="bg-[#0b57d0]/5 border border-[#e1e5ea] rounded-xl p-3 overflow-x-auto font-mono text-[10px] text-[#1f1f1f] leading-relaxed">{`export default {
  async email(message, env, ctx) {
    await fetch("${origin}/api/inbound", {
      method: "POST",
      headers: {
        "content-type": "message/rfc822",
        "x-webhook-secret": env.INBXR_WEBHOOK_SECRET,
      },
      body: message.raw,
    });
  },
};`}</pre>
                              <div className="absolute top-2 right-2">
                                <CopyButton value={`export default {\n  async email(message, env, ctx) {\n    await fetch("${origin}/api/inbound", {\n      method: "POST",\n      headers: {\n        "content-type": "message/rfc822",\n        "x-webhook-secret": env.INBXR_WEBHOOK_SECRET,\n      },\n      body: message.raw,\n    });\n  },\n};`} />
                              </div>
                            </div>
                          </li>
                          <li>
                            In the Worker's <strong>Settings → Variables</strong>, add{" "}
                            <code className="font-mono">INBXR_WEBHOOK_SECRET</code> ={" "}
                            <code className="font-mono">{webhookSecret}</code>{" "}
                            <span className="inline-flex items-center gap-1 align-middle"><CopyButton value={webhookSecret} /></span>{" "}
                            (keeps the secret out of the code).
                          </li>
                          <li>
                            Back in <strong>Email Routing → Routing rules → Catch-all</strong>,
                            set the action to <strong>Send to a Worker</strong> and pick{" "}
                            <code className="font-mono">inbxr-ingest</code>. Enable it.
                          </li>
                          <li>
                            Send a test email to{" "}
                            <code className="font-mono">demo@{domain.trim() || "your-domain"}</code>{" "}
                            from any mailbox — the go-live step of this wizard
                            will confirm its arrival.
                          </li>
                        </ol>
                      </details>

                      <p className="text-[11px] text-[#5f6368] leading-relaxed">
                        Your provider&apos;s MX records (e.g. Cloudflare Email
                        Routing) keep handling inbound mail — no DNS changes
                        are needed on this path. Not on Cloudflare? SendGrid
                        Inbound Parse and Mailgun Routes work too — see{" "}
                        <strong>docs/api.md</strong>. The secret can be rotated
                        later in Admin → Domain &amp; DNS.
                      </p>
                    </div>
                  )}

                  {error && <p className="text-xs text-[#b3261e]">{error}</p>}

                  <div className="flex items-center justify-between gap-3 pt-1">
                    <span />
                    <button
                      type="button"
                      onClick={() => {
                        if (validateDomain()) setStepIndex(1);
                      }}
                      className="inline-flex items-center gap-2 bg-[#0b57d0] hover:bg-[#0842a0] text-white font-medium text-sm px-6 py-2.5 rounded-full transition-colors cursor-pointer shadow-xs"
                    >
                      <span>Continue</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* Step: Admin account */}
              {currentStep === "admin" && (
                <div className="space-y-4 mt-4">
                  <p className="text-xs text-[#444746] leading-relaxed">
                    This account manages users, mailboxes, domain and settings
                    at <code className="font-mono text-[#0b57d0]">/admin</code>.
                    Store the password safely — it is the recovery path for
                    this instance.
                  </p>
                  <div>
                    <label
                      htmlFor="setup-admin-email"
                      className="block text-xs font-medium text-[#444746] mb-2"
                    >
                      Admin email
                    </label>
                    <div className={inputClass(false)}>
                      <AtSign className="w-4 h-4 text-[#5f6368] ml-3.5 shrink-0" />
                      <input
                        id="setup-admin-email"
                        type="email"
                        autoFocus
                        value={adminEmail}
                        onChange={(e) => setAdminEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full px-3.5 py-3 text-sm text-[#1f1f1f] placeholder-[#8e918f] focus:outline-none bg-transparent"
                      />
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="setup-admin-password"
                      className="block text-xs font-medium text-[#444746] mb-2"
                    >
                      Admin password (min. 8 characters)
                    </label>
                    <div className={inputClass(false)}>
                      <Lock className="w-4 h-4 text-[#5f6368] ml-3.5 shrink-0" />
                      <input
                        id="setup-admin-password"
                        type="password"
                        value={adminPassword}
                        onChange={(e) => setAdminPassword(e.target.value)}
                        placeholder="Choose a strong password"
                        className="w-full px-3.5 py-3 text-sm text-[#1f1f1f] placeholder-[#8e918f] focus:outline-none bg-transparent"
                      />
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="setup-admin-password-confirm"
                      className="block text-xs font-medium text-[#444746] mb-2"
                    >
                      Confirm password
                    </label>
                    <div className={inputClass(false)}>
                      <Lock className="w-4 h-4 text-[#5f6368] ml-3.5 shrink-0" />
                      <input
                        id="setup-admin-password-confirm"
                        type="password"
                        value={adminPasswordConfirm}
                        onChange={(e) => setAdminPasswordConfirm(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            if (!adminEmail.trim()) {
                              setError("Enter an admin email address");
                              return;
                            }
                            if (adminPassword.length < 8) {
                              setError("Password must be at least 8 characters");
                              return;
                            }
                            if (adminPassword !== adminPasswordConfirm) {
                              setError("Passwords do not match");
                              return;
                            }
                            setError("");
                            setStepIndex(2);
                          }
                        }}
                        placeholder="Repeat the password"
                        className="w-full px-3.5 py-3 text-sm text-[#1f1f1f] placeholder-[#8e918f] focus:outline-none bg-transparent"
                      />
                    </div>
                  </div>
                  {error && <p className="text-xs text-[#b3261e]">{error}</p>}
                  <div className="flex items-center justify-between gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setStepIndex(0)}
                      className="inline-flex items-center gap-1 text-xs text-[#5f6368] hover:text-[#1f1f1f] cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Back
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!adminEmail.trim()) {
                          setError("Enter an admin email address");
                          return;
                        }
                        if (adminPassword.length < 8) {
                          setError("Password must be at least 8 characters");
                          return;
                        }
                        if (adminPassword !== adminPasswordConfirm) {
                          setError("Passwords do not match");
                          return;
                        }
                        setError("");
                        setStepIndex(2);
                      }}
                      className="inline-flex items-center gap-2 bg-[#0b57d0] hover:bg-[#0842a0] text-white font-medium text-sm px-6 py-2.5 rounded-full transition-colors cursor-pointer shadow-xs"
                    >
                      <span>Continue</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* Step: Auth mode */}
              {currentStep === "auth" && (
                <div className="space-y-3 mt-4">
                  {AUTH_MODE_CARDS.map((card) => (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => setAuthMode(card.id)}
                      className={`w-full text-left rounded-2xl border p-4 transition-all cursor-pointer ${
                        authMode === card.id
                          ? "border-[#0b57d0] ring-1 ring-[#0b57d0] bg-[#f8fafd]"
                          : "border-[#e1e5ea] hover:border-[#747775] bg-white"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <div
                            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                              card.caution ? "bg-amber-50" : "bg-[#e8f0fe]"
                            }`}
                          >
                            {card.caution ? (
                              <ShieldAlert className="w-4 h-4 text-amber-600" />
                            ) : (
                              <ShieldCheck className="w-4 h-4 text-[#0b57d0]" />
                            )}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="text-sm font-semibold text-[#1f1f1f]">
                                {card.title}
                              </h3>
                              {card.recommended && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-semibold border border-emerald-200">
                                  Recommended
                                </span>
                              )}
                              {card.caution && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[10px] font-semibold border border-amber-200">
                                  Not recommended
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-[#444746] leading-relaxed mt-1">
                              {card.description}
                            </p>
                          </div>
                        </div>
                        <div
                          className={`w-4 h-4 rounded-full border-2 shrink-0 mt-1 ${
                            authMode === card.id
                              ? "border-[#0b57d0] bg-[#0b57d0]"
                              : "border-[#747775]"
                          }`}
                        />
                      </div>
                    </button>
                  ))}

                  {authMode === "otp" && (
                    <>
                      <div>
                        <label
                          htmlFor="setup-otp-domain"
                          className="block text-xs font-medium text-[#444746] mb-2"
                        >
                          Allowed email domain (optional)
                        </label>
                        <div className={inputClass(false)}>
                          <span className="pl-3.5 pr-2 py-3 text-xs text-[#444746] font-mono whitespace-nowrap select-none">
                            @
                          </span>
                          <input
                            id="setup-otp-domain"
                            type="text"
                            value={otpDomain}
                            onChange={(e) => setOtpDomain(e.target.value)}
                            placeholder="example.com"
                            className="w-full px-3 py-3 text-sm text-[#1f1f1f] placeholder-[#8e918f] focus:outline-none bg-transparent"
                          />
                        </div>
                        <p className="mt-1.5 text-[11px] text-[#5f6368] leading-relaxed">
                          Anyone with an email at this domain can request a
                          sign-in link. Leave blank to require per-user
                          allowlisting in the admin console instead.
                        </p>
                      </div>

                      <div className="rounded-2xl border border-[#e1e5ea] bg-[#f8fafd] p-4 space-y-3">
                        <div className="flex items-center gap-2 text-xs font-semibold text-[#1f1f1f]">
                          <Server className="w-4 h-4 text-[#0b57d0]" />
                          SMTP server (for sending magic links)
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          <div className="col-span-2">
                            <input
                              type="text"
                              value={smtp.host}
                              onChange={(e) =>
                                setSmtp({ ...smtp, host: e.target.value })
                              }
                              placeholder="smtp.example.com"
                              className="w-full px-3 py-2.5 text-xs rounded-xl border border-[#747775] text-[#1f1f1f] placeholder-[#8e918f] focus:outline-none focus:border-[#0b57d0] bg-white"
                            />
                          </div>
                          <input
                            type="number"
                            value={smtp.port}
                            onChange={(e) =>
                              setSmtp({ ...smtp, port: e.target.value })
                            }
                            placeholder="587"
                            className="w-full px-3 py-2.5 text-xs rounded-xl border border-[#747775] text-[#1f1f1f] placeholder-[#8e918f] focus:outline-none focus:border-[#0b57d0] bg-white"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={smtp.user}
                            onChange={(e) =>
                              setSmtp({ ...smtp, user: e.target.value })
                            }
                            placeholder="SMTP username (optional)"
                            className="w-full px-3 py-2.5 text-xs rounded-xl border border-[#747775] text-[#1f1f1f] placeholder-[#8e918f] focus:outline-none focus:border-[#0b57d0] bg-white"
                          />
                          <input
                            type="password"
                            value={smtp.pass}
                            onChange={(e) =>
                              setSmtp({ ...smtp, pass: e.target.value })
                            }
                            placeholder="SMTP password (optional)"
                            className="w-full px-3 py-2.5 text-xs rounded-xl border border-[#747775] text-[#1f1f1f] placeholder-[#8e918f] focus:outline-none focus:border-[#0b57d0] bg-white"
                          />
                        </div>
                        <input
                          type="text"
                          value={smtp.from}
                          onChange={(e) =>
                            setSmtp({ ...smtp, from: e.target.value })
                          }
                          placeholder={`From address, e.g. inbxr@${domain.trim() || "yourdomain.com"}`}
                          className="w-full px-3 py-2.5 text-xs rounded-xl border border-[#747775] text-[#1f1f1f] placeholder-[#8e918f] focus:outline-none focus:border-[#0b57d0] bg-white"
                        />
                        <label className="inline-flex items-center gap-2 text-[11px] text-[#444746] cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={smtp.secure}
                            onChange={(e) =>
                              setSmtp({ ...smtp, secure: e.target.checked })
                            }
                            className="rounded border-[#747775] text-[#0b57d0] focus:ring-[#0b57d0]"
                          />
                          Use implicit TLS/SSL (port 465)
                        </label>
                        <p className="text-[11px] text-[#5f6368] leading-relaxed">
                          Skip this now and configure later in Admin →
                          Settings, or via the{" "}
                          <code className="font-mono">SMTP_*</code> environment
                          variables. In development mode, codes are printed to
                          the server console when SMTP is not configured.
                        </p>
                      </div>
                    </>
                  )}

                  {authMode === "password" && (
                    <div className="rounded-2xl border border-[#e1e5ea] bg-[#f8fafd] p-4 flex gap-3">
                      <UserRound className="w-4 h-4 text-[#0b57d0] shrink-0 mt-0.5" />
                      <p className="text-xs text-[#444746] leading-relaxed">
                        After setup, create user accounts (email + password) in{" "}
                        <strong>Admin → Users</strong>. Only users you create
                        will be able to sign in.
                      </p>
                    </div>
                  )}

                  {authMode === "open" && (
                    <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 flex gap-3">
                      <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <p className="text-xs text-amber-900 leading-relaxed">
                        <strong>Open access offers no authentication.</strong>{" "}
                        Anyone who discovers this URL will be able to read
                        every mailbox and delete messages. Only choose this
                        for isolated, personal, or throwaway environments. A
                        persistent warning banner will be shown.
                      </p>
                    </div>
                  )}

                  {error && <p className="text-xs text-[#b3261e]">{error}</p>}

                  <div className="flex items-center justify-between gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setStepIndex(1)}
                      className="inline-flex items-center gap-1 text-xs text-[#5f6368] hover:text-[#1f1f1f] cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Back
                    </button>
                    <button
                      type="button"
                      onClick={() => setStepIndex(3)}
                      className="inline-flex items-center gap-2 bg-[#0b57d0] hover:bg-[#0842a0] text-white font-medium text-sm px-6 py-2.5 rounded-full transition-colors cursor-pointer shadow-xs"
                    >
                      <span>
                        {showSmtpTestStep ? "Test delivery" : "Go live"}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* Step: SMTP test send */}
              {currentStep === "smtp-test" && (
                <div className="space-y-4 mt-4">
                  <p className="text-xs text-[#444746] leading-relaxed">
                    Send a real test email through your relay to confirm
                    magic-link delivery works. If it lands, sign-in emails
                    will too.
                  </p>
                  <div>
                    <label
                      htmlFor="setup-test-recipient"
                      className="block text-xs font-medium text-[#444746] mb-2"
                    >
                      Send test to
                    </label>
                    <div className={inputClass(false)}>
                      <AtSign className="w-4 h-4 text-[#5f6368] ml-3.5 shrink-0" />
                      <input
                        id="setup-test-recipient"
                        type="email"
                        value={testRecipient}
                        onChange={(e) => setTestRecipient(e.target.value)}
                        placeholder={adminEmail || "you@example.com"}
                        className="w-full px-3.5 py-3 text-sm text-[#1f1f1f] placeholder-[#8e918f] focus:outline-none bg-transparent"
                      />
                    </div>
                  </div>

                  {testResult === "sent" && (
                    <div className="flex items-center gap-2 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2.5">
                      <Check className="w-4 h-4 shrink-0" />
                      <span>Test email sent — check the inbox it was delivered to.</span>
                    </div>
                  )}
                  {testResult === "failed" && testError && (
                    <div className="text-xs text-[#b3261e] bg-red-50 border border-red-200 rounded-xl px-3 py-2.5">
                      {testError}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setStepIndex(2)}
                      className="inline-flex items-center gap-1 text-xs text-[#5f6368] hover:text-[#1f1f1f] cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Back
                    </button>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setStepIndex(4)}
                        className="text-xs text-[#5f6368] hover:text-[#1f1f1f] cursor-pointer"
                      >
                        Skip
                      </button>
                      <button
                        type="button"
                        onClick={handleTestSend}
                        disabled={testResult === "sending"}
                        className="inline-flex items-center gap-2 bg-[#0b57d0] hover:bg-[#0842a0] disabled:opacity-60 text-white font-medium text-sm px-6 py-2.5 rounded-full transition-colors cursor-pointer shadow-xs"
                      >
                        <Send className="w-4 h-4" />
                        <span>
                          {testResult === "sending" ? "Sending..." : "Send test email"}
                        </span>
                      </button>
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setStepIndex(4)}
                      className="inline-flex items-center gap-1.5 text-xs text-[#0b57d0] hover:underline font-medium cursor-pointer"
                    >
                      <span>Continue to go-live check</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {/* Step: Go live */}
              {currentStep === "golive" && (
                <div className="space-y-4 mt-4">
                  <p className="text-xs text-[#444746] leading-relaxed">
                    Final check — this verifies the whole inbound path
                    (DNS/MX, firewall, port {process.env.NODE_ENV === "production" ? "25" : "2525"})
                    end-to-end. Send any email from any mailbox to:
                  </p>
                  <div className="flex items-center justify-between gap-2 bg-[#f8fafd] border border-[#e1e5ea] rounded-xl px-4 py-3">
                    <code className="font-mono text-sm text-[#0b57d0] truncate">
                      demo@{domain.trim() || "your-domain"}
                    </code>
                    <CopyButton value={`demo@${domain.trim()}`} />
                  </div>

                  <div
                    className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-3 text-xs ${
                      liveStatus === "arrived"
                        ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                        : "bg-[#f8fafd] border-[#e1e5ea] text-[#444746]"
                    }`}
                  >
                    {liveStatus === "arrived" ? (
                      <>
                        <Check className="w-4 h-4 shrink-0" />
                        <span>
                          Email arrived — your instance is receiving mail.
                        </span>
                      </>
                    ) : (
                      <>
                        <Inbox className="w-4 h-4 shrink-0 animate-pulse" />
                        <span>
                          Watching for the test email... (retries every 3
                          seconds)
                        </span>
                      </>
                    )}
                  </div>

                  {error && <p className="text-xs text-[#b3261e]">{error}</p>}

                  <div className="flex items-center justify-between gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setStepIndex(showSmtpTestStep ? 3 : 2)}
                      className="inline-flex items-center gap-1 text-xs text-[#5f6368] hover:text-[#1f1f1f] cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Back
                    </button>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={handleFinish}
                        disabled={busy}
                        className="text-xs text-[#5f6368] hover:text-[#1f1f1f] cursor-pointer"
                      >
                        Skip &amp; finish
                      </button>
                      <button
                        type="button"
                        onClick={handleFinish}
                        disabled={busy}
                        className="inline-flex items-center gap-2 bg-[#0b57d0] hover:bg-[#0842a0] disabled:opacity-60 text-white font-medium text-sm px-6 py-2.5 rounded-full transition-colors cursor-pointer shadow-xs"
                      >
                        <KeyRound className="w-4 h-4" />
                        <span>{busy ? "Finishing setup..." : "Finish setup"}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <p className="text-center text-[11px] text-[#5f6368] flex items-center justify-center gap-1.5">
          <Globe className="w-3 h-3" />
          Domain:{" "}
          <code className="font-mono">
            {domain.trim() || mailDomain || "not set yet"}
          </code>
          {" — "}configurable any time in Admin → Domain &amp; DNS
        </p>
      </div>
    </div>
  );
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
