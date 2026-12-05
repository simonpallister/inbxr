import React from "react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Mail, Shield, Globe } from "lucide-react";
import { getAdminSessionFromCookieStore } from "@/lib/auth";
import { isInitialized } from "@/lib/settings";
import { AdminSignIn } from "@/components/AdminSignIn";
import { AdminNav, AdminSignOutButton } from "@/components/AdminChrome";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin Console – inbxr",
};

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (!isInitialized()) {
    redirect("/setup");
  }

  // Server-side gate: no session, non-admin role or a disabled/demoted
  // admin account renders the sign-in view instead of the console.
  const cookieStore = await cookies();
  const adminSession = getAdminSessionFromCookieStore(cookieStore);
  if (!adminSession) {
    return <AdminSignIn />;
  }

  return (
    <div className="h-screen w-full overflow-y-auto bg-[#f6f8fc] text-[#1f1f1f] flex flex-col select-text">
      {/* Top Header */}
      <header className="bg-white border-b border-[#e1e5ea] px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <a
            href="/"
            className="inline-flex items-center gap-2.5 select-none hover:opacity-90"
          >
            <div className="w-9 h-9 rounded-xl bg-[#0b57d0] flex items-center justify-center shadow-2xs">
              <Mail className="w-4 h-4 text-white" />
            </div>
            <span className="text-xl font-semibold text-[#1f1f1f] tracking-tight">
              inbxr
            </span>
          </a>
          <span className="text-[#dadce0]">/</span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#e8f0fe] text-[#0b57d0] text-xs font-semibold">
            <Shield className="w-3.5 h-3.5" />
            <span>Admin Console</span>
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <a
            href="/"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#dadce0] bg-white hover:bg-[#f8fafd] text-xs font-medium text-[#3c4043] transition-colors"
          >
            <span>Main Launcher (/)</span>
          </a>
          <a
            href="/m/all"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#d3e3fd] bg-[#e8f0fe] hover:bg-[#d3e3fd] text-xs font-semibold text-[#0b57d0] transition-colors"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Catch-All Inbox (/m/all)</span>
          </a>
          <AdminSignOutButton />
        </div>
      </header>

      {/* Nav */}
      <div className="bg-white border-b border-[#e1e5ea] px-6">
        <AdminNav />
      </div>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto p-6 space-y-6">
        {children}
      </main>
    </div>
  );
}
