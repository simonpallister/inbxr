"use client";

import React, { useState, useEffect } from "react";
import {
  Mail,
  ArrowRight,
  Globe,
  ShieldAlert,
  ShieldCheck,
  KeyRound,
  Lock,
  LogOut,
  RotateCcw,
} from "lucide-react";
import { getMailboxPath } from "@/lib/mailbox-url";
import type { AuthMode } from "@/lib/settings";

interface LoginScreenProps {
  domain: string;
  staffEmail: string | null;
  authMode: AuthMode;
  pendingMailbox?: string | null;
  onAuthenticated: (staffEmail: string) => void;
  onStaffSignOut: () => void;
  onLogin: (username: string) => void;
}

export function LoginScreen({
  domain,
  staffEmail,
  authMode,
  pendingMailbox = null,
  onAuthenticated,
  onStaffSignOut,
  onLogin,
}: LoginScreenProps) {
  const [username, setUsername] = useState("");
  const [error, setError] = useState("");

  // OTP (magic code) auth state
  const [otpEmail, setOtpEmail] = useState("");
  const [authStep, setAuthStep] = useState<"email" | "code">("email");
  const [targetOtpEmail, setTargetOtpEmail] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [authError, setAuthError] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [devCodeHint, setDevCodeHint] = useState<string | null>(null);

  // Password auth state
  const [passwordEmail, setPasswordEmail] = useState("");
  const [passwordValue, setPasswordValue] = useState("");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const err = params.get("auth_error");
    if (err) {
      setAuthError(err);
      params.delete("auth_error");
      const nextSearch = params.toString();
      window.history.replaceState(
        null,
        "",
        window.location.pathname + (nextSearch ? `?${nextSearch}` : "")
      );
    }
  }, []);

  const nextPath = pendingMailbox
    ? getMailboxPath(pendingMailbox)
    : typeof window !== "undefined"
      ? window.location.pathname
      : "/";

  const handleRequestCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpEmail.trim()) {
      setAuthError("Enter your email address");
      return;
    }

    setAuthBusy(true);
    setAuthError("");
    setDevCodeHint(null);

    try {
      const res = await fetch("/api/auth/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: otpEmail.trim(), nextPath }),
      });

      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || "Could not send verification code.");
        return;
      }

      setTargetOtpEmail(data.email || otpEmail.trim());
      setAuthStep("code");
      setOtpCode("");
      if (data.devCode) {
        setDevCodeHint(String(data.devCode));
      }
    } catch {
      setAuthError("Network error while requesting verification code.");
    } finally {
      setAuthBusy(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = otpCode.replace(/\D/g, "").slice(0, 6);
    if (cleanCode.length !== 6) {
      setAuthError("Enter the 6-digit code from your email");
      return;
    }

    setAuthBusy(true);
    setAuthError("");

    try {
      const res = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: targetOtpEmail,
          code: cleanCode,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.authenticated) {
        setAuthError(data.error || "Invalid verification code.");
        return;
      }

      onAuthenticated(data.email || targetOtpEmail);
    } catch {
      setAuthError("Network error while verifying code.");
    } finally {
      setAuthBusy(false);
    }
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordEmail.trim() || !passwordValue) {
      setAuthError("Enter your email and password");
      return;
    }

    setAuthBusy(true);
    setAuthError("");

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: passwordEmail.trim(),
          password: passwordValue,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.authenticated) {
        setAuthError(data.error || "Invalid email or password.");
        return;
      }

      onAuthenticated(data.email || passwordEmail.trim());
    } catch {
      setAuthError("Network error while signing in.");
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSubmitMailbox = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = username
      .trim()
      .toLowerCase()
      .split("@")[0]
      .replace(/[^a-z0-9._+-]/g, "");

    if (!cleaned) {
      setError("Enter a mailbox name (e.g. jane.smith123)");
      return;
    }
    setError("");
    onLogin(cleaned);
  };

  const showOpenWarning = authMode === "open";

  const authModeLabel =
    authMode === "otp"
      ? "Magic-link sign-in"
      : authMode === "password"
        ? "Account sign-in"
        : "Open access";

  return (
    <div className="h-screen w-full bg-[#f0f4f9] flex flex-col items-center p-6 select-text overflow-y-auto">
      <div className="w-full max-w-md my-auto space-y-4">
        {/* Open-access warning */}
        {showOpenWarning && (
          <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 flex gap-3">
            <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-900 leading-relaxed">
              <p className="font-semibold mb-1">Open access is enabled</p>
              <p>
                This instance is running in <strong>open access</strong> mode:
                anyone with the URL can view every mailbox. Switch to
                magic-link or password sign-in in{" "}
                <a href="/admin" className="font-semibold underline">
                  Admin → Settings
                </a>
                .
              </p>
            </div>
          </div>
        )}

        <div className="bg-white rounded-[28px] shadow-[0_2px_10px_rgba(0,0,0,0.06)] border border-[#e1e5ea] p-7 sm:p-8">
          {/* Brand */}
          <div className="flex items-center justify-between mb-6">
            <div className="inline-flex items-center gap-2.5 select-none">
              <div className="w-10 h-10 rounded-xl bg-[#0b57d0] flex items-center justify-center shadow-xs">
                <Mail className="w-5 h-5 text-white" />
              </div>
              <span className="text-2xl font-semibold text-[#1f1f1f] tracking-tight">
                inbxr
              </span>
            </div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#f1f3f4] text-[#444746] text-[11px] font-medium">
              {authMode === "open" ? (
                <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
              ) : (
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              )}
              {authModeLabel}
            </span>
          </div>

          {!staffEmail || authMode === "open" ? (
            <>
              {authMode === "otp" && (
                <div className="mb-6">
                  {authStep === "email" ? (
                    <form onSubmit={handleRequestCode} className="space-y-4">
                      <div>
                        <h2 className="text-xl font-semibold text-[#1f1f1f] tracking-tight">
                          Sign in with a magic link
                        </h2>
                        <p className="text-xs text-[#444746] mt-1 mb-5 leading-relaxed">
                          We&apos;ll email you a 6-digit code and a one-click
                          sign-in link. This unlocks{" "}
                          <strong>inbxr</strong> on this browser for 90 days.
                          {pendingMailbox && (
                            <span className="block mt-1.5 text-[#0b57d0] font-medium">
                              After verifying, you&apos;ll go straight to{" "}
                              <code className="font-mono">
                                {pendingMailbox === "__all__"
                                  ? "/m/all"
                                  : `/m/${pendingMailbox}`}
                              </code>
                              .
                            </span>
                          )}
                        </p>
                        <label
                          htmlFor="otp-email-input"
                          className="block text-xs font-medium text-[#444746] mb-2"
                        >
                          Email address
                        </label>
                        <div
                          className={`flex items-center rounded-xl border ${
                            authError
                              ? "border-[#b3261e] ring-1 ring-[#b3261e]"
                              : "border-[#747775] focus-within:border-[#0b57d0] focus-within:ring-1 focus-within:ring-[#0b57d0]"
                          } bg-white overflow-hidden transition-all`}
                        >
                          <input
                            id="otp-email-input"
                            type="email"
                            autoFocus
                            value={otpEmail}
                            onChange={(e) => {
                              setOtpEmail(e.target.value);
                              if (authError) setAuthError("");
                            }}
                            placeholder="you@example.com"
                            className="w-full px-4 py-3 text-[15px] text-[#1f1f1f] placeholder-[#8e918f] focus:outline-none bg-transparent"
                          />
                        </div>
                        {authError && (
                          <p className="mt-1.5 text-xs text-[#b3261e]">
                            {authError}
                          </p>
                        )}
                      </div>

                      <button
                        type="submit"
                        disabled={authBusy}
                        className="w-full inline-flex items-center justify-center gap-2 bg-[#0b57d0] hover:bg-[#0842a0] disabled:opacity-60 text-white font-medium text-sm px-6 py-3 rounded-full transition-colors cursor-pointer shadow-xs"
                      >
                        <span>
                          {authBusy ? "Sending code..." : "Send Magic Link"}
                        </span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={handleVerifyCode} className="space-y-4">
                      <div>
                        <h2 className="text-xl font-semibold text-[#1f1f1f] tracking-tight">
                          Enter your verification code
                        </h2>
                        <p className="text-xs text-[#444746] mt-1 mb-5 leading-relaxed">
                          We sent a 6-digit code and 1-click sign-in link to{" "}
                          <strong className="text-[#1f1f1f] font-medium">
                            {targetOtpEmail}
                          </strong>
                          .
                        </p>
                        <label
                          htmlFor="otp-code-input"
                          className="block text-xs font-medium text-[#444746] mb-2"
                        >
                          6-digit verification code
                        </label>
                        <div
                          className={`flex items-center rounded-xl border ${
                            authError
                              ? "border-[#b3261e] ring-1 ring-[#b3261e]"
                              : "border-[#747775] focus-within:border-[#0b57d0] focus-within:ring-1 focus-within:ring-[#0b57d0]"
                          } bg-white overflow-hidden transition-all`}
                        >
                          <KeyRound className="w-4 h-4 text-[#5f6368] ml-3.5 shrink-0" />
                          <input
                            id="otp-code-input"
                            type="text"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            autoFocus
                            maxLength={6}
                            value={otpCode}
                            onChange={(e) => {
                              setOtpCode(e.target.value.replace(/\D/g, ""));
                              if (authError) setAuthError("");
                            }}
                            placeholder="123456"
                            className="w-full px-3.5 py-3 text-lg font-mono tracking-[0.3em] text-[#1f1f1f] placeholder-[#8e918f] focus:outline-none bg-transparent"
                          />
                        </div>
                        {authError && (
                          <p className="mt-1.5 text-xs text-[#b3261e]">
                            {authError}
                          </p>
                        )}
                        {devCodeHint && (
                          <div className="mt-2.5 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                            <strong>Dev Mode OTP:</strong>{" "}
                            <code className="font-mono font-bold">
                              {devCodeHint}
                            </code>
                          </div>
                        )}
                      </div>

                      <button
                        type="submit"
                        disabled={authBusy}
                        className="w-full inline-flex items-center justify-center gap-2 bg-[#0b57d0] hover:bg-[#0842a0] disabled:opacity-60 text-white font-medium text-sm px-6 py-3 rounded-full transition-colors cursor-pointer shadow-xs"
                      >
                        <span>
                          {authBusy ? "Verifying..." : "Verify & Unlock"}
                        </span>
                        <ArrowRight className="w-4 h-4" />
                      </button>

                      <div className="pt-2 flex items-center justify-between text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            setAuthStep("email");
                            setAuthError("");
                            setOtpCode("");
                          }}
                          className="inline-flex items-center gap-1 text-[#5f6368] hover:text-[#1f1f1f] cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Use a different email</span>
                        </button>

                        <button
                          type="button"
                          disabled={authBusy}
                          onClick={handleRequestCode}
                          className="text-[#0b57d0] hover:underline font-medium cursor-pointer"
                        >
                          Resend code
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}

              {authMode === "password" && (
                <form onSubmit={handlePasswordLogin} className="mb-6 space-y-4">
                  <div>
                    <h2 className="text-xl font-semibold text-[#1f1f1f] tracking-tight">
                      Sign in
                    </h2>
                    <p className="text-xs text-[#444746] mt-1 mb-5 leading-relaxed">
                      Sign in with your inbxr account. This unlocks{" "}
                      <strong>inbxr</strong> on this browser for 90 days.
                      {pendingMailbox && (
                        <span className="block mt-1.5 text-[#0b57d0] font-medium">
                          After signing in, you&apos;ll go straight to{" "}
                          <code className="font-mono">
                            {pendingMailbox === "__all__"
                              ? "/m/all"
                              : `/m/${pendingMailbox}`}
                          </code>
                          .
                        </span>
                      )}
                    </p>
                    <div className="space-y-3">
                      <div
                        className={`flex items-center rounded-xl border ${
                          authError
                            ? "border-[#b3261e] ring-1 ring-[#b3261e]"
                            : "border-[#747775] focus-within:border-[#0b57d0] focus-within:ring-1 focus-within:ring-[#0b57d0]"
                        } bg-white overflow-hidden transition-all`}
                      >
                        <input
                          type="email"
                          autoFocus
                          value={passwordEmail}
                          onChange={(e) => {
                            setPasswordEmail(e.target.value);
                            if (authError) setAuthError("");
                          }}
                          placeholder="you@example.com"
                          className="w-full px-4 py-3 text-[15px] text-[#1f1f1f] placeholder-[#8e918f] focus:outline-none bg-transparent"
                        />
                      </div>
                      <div
                        className={`flex items-center rounded-xl border ${
                          authError
                            ? "border-[#b3261e] ring-1 ring-[#b3261e]"
                            : "border-[#747775] focus-within:border-[#0b57d0] focus-within:ring-1 focus-within:ring-[#0b57d0]"
                        } bg-white overflow-hidden transition-all`}
                      >
                        <Lock className="w-4 h-4 text-[#5f6368] ml-3.5 shrink-0" />
                        <input
                          type="password"
                          value={passwordValue}
                          onChange={(e) => {
                            setPasswordValue(e.target.value);
                            if (authError) setAuthError("");
                          }}
                          placeholder="Password"
                          className="w-full px-3.5 py-3 text-[15px] text-[#1f1f1f] placeholder-[#8e918f] focus:outline-none bg-transparent"
                        />
                      </div>
                    </div>
                    {authError && (
                      <p className="mt-1.5 text-xs text-[#b3261e]">
                        {authError}
                      </p>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={authBusy}
                    className="w-full inline-flex items-center justify-center gap-2 bg-[#0b57d0] hover:bg-[#0842a0] disabled:opacity-60 text-white font-medium text-sm px-6 py-3 rounded-full transition-colors cursor-pointer shadow-xs"
                  >
                    <span>{authBusy ? "Signing in..." : "Sign In"}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              )}

              {/* Mailbox entry — pre-auth it only exists in open mode, where
                  choosing a mailbox IS the sign-in. otp/password show the
                  launcher after signing in (see the signed-in branch). */}
              {authMode === "open" && (
              <div>
                <h2 className="text-xl font-semibold text-[#1f1f1f] tracking-tight mb-1">
                  Open an inbox
                </h2>
                <p className="text-xs text-[#444746] mb-4 leading-relaxed">
                  Enter any persona username to open its live inbox immediately.
                </p>

                <form onSubmit={handleSubmitMailbox} className="space-y-4">
                  <div>
                    <div
                      className={`flex items-center rounded-xl border ${
                        error
                          ? "border-[#b3261e] ring-1 ring-[#b3261e]"
                          : "border-[#747775] focus-within:border-[#0b57d0] focus-within:ring-1 focus-within:ring-[#0b57d0]"
                      } bg-white overflow-hidden transition-all`}
                    >
                      <input
                        id="mailbox-input"
                        type="text"
                        value={username}
                        onChange={(e) => {
                          setUsername(e.target.value);
                          if (error) setError("");
                        }}
                        placeholder="jane.smith123"
                        className="w-full px-4 py-3 text-[15px] text-[#1f1f1f] placeholder-[#8e918f] focus:outline-none bg-transparent"
                      />
                      <span className="pr-3.5 pl-2.5 py-3 text-xs text-[#444746] bg-[#f8fafd] border-l border-[#e1e5ea] font-mono whitespace-nowrap select-none">
                        @{domain}
                      </span>
                    </div>
                    {error ? (
                      <p className="mt-1.5 text-xs text-[#b3261e]">{error}</p>
                    ) : (
                      <p className="mt-2 text-[11px] text-[#5f6368]">
                        You can also open any inbox directly via{" "}
                        <code className="text-[#0b57d0] font-mono">
                          /m/{username.trim() || "username"}
                        </code>
                      </p>
                    )}
                  </div>

                  <button
                    type="submit"
                    className="w-full inline-flex items-center justify-center gap-2 bg-[#0b57d0] hover:bg-[#0842a0] text-white font-medium text-sm px-6 py-3 rounded-full transition-colors cursor-pointer shadow-xs"
                  >
                    <span>Open Inbox</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>

                <div className="mt-4">
                  <a
                    href={getMailboxPath("__all__")}
                    onClick={(e) => {
                      if (
                        !e.metaKey &&
                        !e.ctrlKey &&
                        !e.shiftKey &&
                        e.button === 0
                      ) {
                        e.preventDefault();
                        onLogin("__all__");
                      }
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full border border-[#d3e3fd] bg-[#f8fafd] hover:bg-[#e8f0fe] text-xs text-[#0b57d0] font-medium transition-colors cursor-pointer"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>View All Domain Mailboxes (/m/all)</span>
                  </a>
                </div>
              </div>
              )}
            </>
          ) : (
            /* Signed in (otp/password modes): mailbox launcher */
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-medium truncate">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{staffEmail}</span>
                </div>
                <button
                  type="button"
                  onClick={onStaffSignOut}
                  title="Sign out"
                  className="inline-flex items-center gap-1 text-[11px] text-[#5f6368] hover:text-[#b3261e] transition-colors cursor-pointer shrink-0"
                >
                  <LogOut className="w-3 h-3" />
                  <span>Sign Out</span>
                </button>
              </div>

              <h2 className="text-xl font-semibold text-[#1f1f1f] tracking-tight">
                Open an inbox
              </h2>
              <p className="text-xs text-[#444746] mt-1 mb-6 leading-relaxed">
                Enter any persona username to open its live inbox immediately.
              </p>

              <form onSubmit={handleSubmitMailbox} className="space-y-4">
                <div>
                  <label
                    htmlFor="mailbox-input"
                    className="block text-xs font-medium text-[#444746] mb-2"
                  >
                    Mailbox address
                  </label>
                  <div
                    className={`flex items-center rounded-xl border ${
                      error
                        ? "border-[#b3261e] ring-1 ring-[#b3261e]"
                        : "border-[#747775] focus-within:border-[#0b57d0] focus-within:ring-1 focus-within:ring-[#0b57d0]"
                    } bg-white overflow-hidden transition-all`}
                  >
                    <input
                      id="mailbox-input"
                      type="text"
                      autoFocus
                      value={username}
                      onChange={(e) => {
                        setUsername(e.target.value);
                        if (error) setError("");
                      }}
                      placeholder="jane.smith123"
                      className="w-full px-4 py-3 text-[15px] text-[#1f1f1f] placeholder-[#8e918f] focus:outline-none bg-transparent"
                    />
                    <span className="pr-3.5 pl-2.5 py-3 text-xs text-[#444746] bg-[#f8fafd] border-l border-[#e1e5ea] font-mono whitespace-nowrap select-none">
                      @{domain}
                    </span>
                  </div>
                  {error ? (
                    <p className="mt-1.5 text-xs text-[#b3261e]">{error}</p>
                  ) : (
                    <p className="mt-2 text-[11px] text-[#5f6368]">
                      You can also open any inbox directly via{" "}
                      <code className="text-[#0b57d0] font-mono">
                        /m/{username.trim() || "username"}
                      </code>
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-2 bg-[#0b57d0] hover:bg-[#0842a0] text-white font-medium text-sm px-6 py-3 rounded-full transition-colors cursor-pointer shadow-xs"
                >
                  <span>Open Inbox</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              <div className="mt-6 pt-5 border-t border-[#e1e5ea]">
                <a
                  href={getMailboxPath("__all__")}
                  onClick={(e) => {
                    if (
                      !e.metaKey &&
                      !e.ctrlKey &&
                      !e.shiftKey &&
                      e.button === 0
                    ) {
                      e.preventDefault();
                      onLogin("__all__");
                    }
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full border border-[#d3e3fd] bg-[#f8fafd] hover:bg-[#e8f0fe] text-xs text-[#0b57d0] font-medium transition-colors cursor-pointer"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>View All Domain Mailboxes (/m/all)</span>
                </a>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-center gap-4 text-[11px] text-[#5f6368]">
          <a
            href="/admin"
            className="inline-flex items-center gap-1 hover:text-[#1f1f1f] transition-colors"
          >
            <ShieldCheck className="w-3 h-3" />
            Admin Console
          </a>
          <span className="text-[#dadce0]">·</span>
          <a
            href="https://github.com/simonpallister/inbxr"
            target="_blank"
            rel="noreferrer"
            className="hover:text-[#1f1f1f] transition-colors"
          >
            Documentation
          </a>
        </div>
      </div>
    </div>
  );
}
