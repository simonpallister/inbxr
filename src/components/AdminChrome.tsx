"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Inbox,
  LayoutDashboard,
  LogOut,
  Settings as SettingsIcon,
  Users,
} from "lucide-react";

const NAV_ITEMS: Array<{
  href: string;
  match: (pathname: string) => boolean;
  label: string;
  icon: React.ReactNode;
}> = [
  {
    href: "/admin/overview",
    match: (p) => p.startsWith("/admin/overview"),
    label: "Overview",
    icon: <LayoutDashboard className="w-3.5 h-3.5" />,
  },
  {
    href: "/admin/mailboxes",
    match: (p) => p.startsWith("/admin/mailboxes"),
    label: "Mailboxes",
    icon: <Inbox className="w-3.5 h-3.5" />,
  },
  {
    href: "/admin/users",
    match: (p) => p.startsWith("/admin/users"),
    label: "Users",
    icon: <Users className="w-3.5 h-3.5" />,
  },
  {
    href: "/admin/settings/domains",
    match: (p) => p.startsWith("/admin/settings"),
    label: "Settings",
    icon: <SettingsIcon className="w-3.5 h-3.5" />,
  },
];

export function AdminNav() {
  const pathname = usePathname();

  return (
    <div className="max-w-6xl w-full mx-auto flex gap-1">
      {NAV_ITEMS.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className={`inline-flex items-center gap-1.5 px-4 py-3 text-xs font-medium border-b-2 transition-colors ${
            item.match(pathname)
              ? "border-[#0b57d0] text-[#0b57d0]"
              : "border-transparent text-[#5f6368] hover:text-[#1f1f1f]"
          }`}
        >
          {item.icon}
          <span>{item.label}</span>
        </Link>
      ))}
    </div>
  );
}

export function AdminSignOutButton() {
  const router = useRouter();

  const handleLogout = async () => {
    try {
      await fetch("/api/admin/logout", { method: "POST" });
    } catch {
      // ignore
    }
    // Re-run the server layout; it renders the sign-in view without a session.
    router.refresh();
  };

  return (
    <button
      type="button"
      onClick={handleLogout}
      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#dadce0] bg-white hover:bg-red-50 hover:text-[#b3261e] hover:border-red-200 text-xs font-medium text-[#5f6368] transition-colors cursor-pointer"
    >
      <LogOut className="w-3.5 h-3.5" />
      <span>Sign Out</span>
    </button>
  );
}

const SETTINGS_SECTIONS: Array<{
  href: string;
  label: string;
}> = [
  { href: "/admin/settings/domains", label: "Domain & DNS" },
  { href: "/admin/settings/authentication", label: "Authentication" },
  { href: "/admin/settings/smtp", label: "SMTP" },
  { href: "/admin/settings/cleanup", label: "Cleanup" },
  { href: "/admin/settings/runtime", label: "Runtime" },
  { href: "/admin/settings/about", label: "About" },
];

export function AdminSettingsNav() {
  const pathname = usePathname();

  return (
    <div className="flex flex-wrap gap-1.5">
      {SETTINGS_SECTIONS.map((section) => (
        <Link
          key={section.href}
          href={section.href}
          className={`px-3.5 py-2 rounded-full text-xs font-medium transition-colors ${
            pathname === section.href
              ? "bg-[#e8f0fe] text-[#0b57d0]"
              : "bg-white text-[#5f6368] hover:bg-[#f8fafd] border border-[#e1e5ea]"
          }`}
        >
          {section.label}
        </Link>
      ))}
    </div>
  );
}
