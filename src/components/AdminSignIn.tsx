"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Mail, Shield, Lock, ArrowRight } from "lucide-react";

export function AdminSignIn() {
  const router = useRouter();
  const [loginEmail, setLoginEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim()) {
      setLoginError("Enter a password");
      return;
    }

    setLoginBusy(true);
    setLoginError("");

    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: loginEmail.trim(), password }),
      });

      const data = await res.json();
      if (!res.ok || !data.authenticated) {
        setLoginError(data.error || "Invalid admin credentials");
        return;
      }

      setPassword("");
      router.refresh();
    } catch {
      setLoginError("Network error while logging in");
    } finally {
      setLoginBusy(false);
    }
  };

  return (
    <div className="h-screen w-full overflow-y-auto bg-[#f0f4f9] flex flex-col justify-center items-center p-6 select-text">
      <div className="w-full max-w-md bg-white rounded-[28px] shadow-[0_2px_10px_rgba(0,0,0,0.06)] border border-[#e1e5ea] p-8">
        <div className="flex items-center justify-between mb-6">
          <div className="inline-flex items-center gap-2.5 select-none">
            <div className="w-9 h-9 rounded-xl bg-[#0b57d0] flex items-center justify-center shadow-xs">
              <Mail className="w-4 h-4 text-white" />
            </div>
            <span className="text-xl font-semibold text-[#1f1f1f] tracking-tight">
              inbxr
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold">
            <Shield className="w-3.5 h-3.5" />
            <span>Admin Console</span>
          </span>
        </div>

        <h1 className="text-xl font-semibold text-[#1f1f1f] tracking-tight">
          Admin sign in
        </h1>
        <p className="text-xs text-[#444746] mt-1 mb-6 leading-relaxed">
          Sign in with an <strong>admin user account</strong> (email +
          password), or leave the email blank to use the{" "}
          <code className="font-mono">ADMIN_PASSWORD</code> environment
          fallback.
        </p>

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label
              htmlFor="admin-email-input"
              className="block text-xs font-medium text-[#444746] mb-2"
            >
              Admin email (optional)
            </label>
            <div
              className={`flex items-center rounded-xl border ${
                loginError
                  ? "border-[#b3261e] ring-1 ring-[#b3261e]"
                  : "border-[#747775] focus-within:border-[#0b57d0] focus-within:ring-1 focus-within:ring-[#0b57d0]"
              } bg-white overflow-hidden transition-all`}
            >
              <input
                id="admin-email-input"
                type="email"
                value={loginEmail}
                onChange={(e) => {
                  setLoginEmail(e.target.value);
                  if (loginError) setLoginError("");
                }}
                placeholder="you@example.com"
                className="w-full px-3.5 py-3 text-sm text-[#1f1f1f] placeholder-[#8e918f] focus:outline-none bg-transparent"
              />
            </div>
          </div>
          <div>
            <label
              htmlFor="admin-password-input"
              className="block text-xs font-medium text-[#444746] mb-2"
            >
              Password
            </label>
            <div
              className={`flex items-center rounded-xl border ${
                loginError
                  ? "border-[#b3261e] ring-1 ring-[#b3261e]"
                  : "border-[#747775] focus-within:border-[#0b57d0] focus-within:ring-1 focus-within:ring-[#0b57d0]"
              } bg-white overflow-hidden transition-all`}
            >
              <Lock className="w-4 h-4 text-[#5f6368] ml-3.5 shrink-0" />
              <input
                id="admin-password-input"
                type="password"
                autoFocus
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (loginError) setLoginError("");
                }}
                placeholder="Admin password"
                className="w-full px-3.5 py-3 text-sm text-[#1f1f1f] placeholder-[#8e918f] focus:outline-none bg-transparent"
              />
            </div>
            {loginError && (
              <p className="mt-1.5 text-xs text-[#b3261e]">{loginError}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={loginBusy}
            className="w-full inline-flex items-center justify-center gap-2 bg-[#0b57d0] hover:bg-[#0842a0] disabled:opacity-60 text-white font-medium text-sm px-6 py-3 rounded-full transition-colors cursor-pointer shadow-xs"
          >
            <span>{loginBusy ? "Signing in..." : "Unlock Admin Console"}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
