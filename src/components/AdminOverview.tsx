"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Mail,
  Inbox,
  MailOpen,
  MailWarning,
  Users,
  Settings as SettingsIcon,
} from "lucide-react";

interface OverviewSummary {
  totalMailboxesWithMail: number;
  totalInboxEmails: number;
  totalUnreadEmails: number;
  totalReadEmails: number;
  totalTrashEmails: number;
}

export function AdminOverview() {
  const [domain, setDomain] = useState("");
  const [summary, setSummary] = useState<OverviewSummary>({
    totalMailboxesWithMail: 0,
    totalInboxEmails: 0,
    totalUnreadEmails: 0,
    totalReadEmails: 0,
    totalTrashEmails: 0,
  });
  const [emptyingTrash, setEmptyingTrash] = useState(false);

  const fetchSummary = useCallback(async () => {
    const res = await fetch("/api/admin/mailboxes?page=1&pageSize=1");
    if (res.status === 401) {
      // Session vanished — re-render so the layout shows the sign-in view.
      window.location.reload();
      return;
    }
    if (!res.ok) return;

    const data = await res.json();
    setDomain(data.domain || "");
    if (data.summary) {
      setSummary(data.summary);
    }
  }, []);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  const handleEmptyAllTrash = async () => {
    setEmptyingTrash(true);
    try {
      const res = await fetch("/api/admin/mailboxes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "empty-trash" }),
      });
      if (res.ok) {
        await fetchSummary();
      }
    } finally {
      setEmptyingTrash(false);
    }
  };

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-4 border border-[#e1e5ea] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-center justify-between text-xs text-[#5f6368] mb-1">
            <span>Active Mailboxes</span>
            <Inbox className="w-4 h-4 text-[#0b57d0]" />
          </div>
          <div className="text-2xl font-semibold text-[#1f1f1f]">
            {summary.totalMailboxesWithMail}
          </div>
          <div className="text-[11px] text-[#5f6368] mt-0.5">
            @{domain} inboxes with messages
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-[#e1e5ea] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-center justify-between text-xs text-[#5f6368] mb-1">
            <span>Total Inbox Emails</span>
            <Mail className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-semibold text-[#1f1f1f]">
            {summary.totalInboxEmails}
          </div>
          <div className="flex items-center justify-between gap-2 text-[11px] text-[#5f6368] mt-0.5">
            <span>+{summary.totalTrashEmails} in trash (auto-purged daily)</span>
            {summary.totalTrashEmails > 0 && (
              <button
                type="button"
                disabled={emptyingTrash}
                onClick={handleEmptyAllTrash}
                className="text-[#b3261e] hover:underline font-medium shrink-0 cursor-pointer"
              >
                {emptyingTrash ? "Emptying..." : "Empty now"}
              </button>
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-[#e1e5ea] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-center justify-between text-xs text-[#5f6368] mb-1">
            <span>Unread Emails</span>
            <MailWarning className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-semibold text-[#0b57d0]">
            {summary.totalUnreadEmails}
          </div>
          <div className="text-[11px] text-[#5f6368] mt-0.5">
            Awaiting open in reading pane
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-[#e1e5ea] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-center justify-between text-xs text-[#5f6368] mb-1">
            <span>Read Emails</span>
            <MailOpen className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-semibold text-emerald-700">
            {summary.totalReadEmails}
          </div>
          <div className="text-[11px] text-[#5f6368] mt-0.5">
            Opened at least once
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-[#e1e5ea] p-5">
        <h3 className="text-sm font-semibold text-[#1f1f1f] mb-3">
          Quick actions
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Link
            href="/admin/users"
            className="rounded-xl border border-[#e1e5ea] hover:border-[#0b57d0] bg-[#f8fafd] hover:bg-[#e8f0fe] p-4 text-left transition-colors"
          >
            <Users className="w-4 h-4 text-[#0b57d0] mb-2" />
            <div className="text-xs font-semibold text-[#1f1f1f]">
              Manage users
            </div>
            <div className="text-[11px] text-[#5f6368] mt-0.5">
              Add accounts, set passwords, grant admin
            </div>
          </Link>
          <Link
            href="/admin/settings/authentication"
            className="rounded-xl border border-[#e1e5ea] hover:border-[#0b57d0] bg-[#f8fafd] hover:bg-[#e8f0fe] p-4 text-left transition-colors"
          >
            <SettingsIcon className="w-4 h-4 text-[#0b57d0] mb-2" />
            <div className="text-xs font-semibold text-[#1f1f1f]">
              Authentication & SMTP
            </div>
            <div className="text-[11px] text-[#5f6368] mt-0.5">
              Switch sign-in mode, configure email delivery
            </div>
          </Link>
          <Link
            href="/admin/mailboxes"
            className="rounded-xl border border-[#e1e5ea] hover:border-[#0b57d0] bg-[#f8fafd] hover:bg-[#e8f0fe] p-4 text-left transition-colors"
          >
            <Inbox className="w-4 h-4 text-[#0b57d0] mb-2" />
            <div className="text-xs font-semibold text-[#1f1f1f]">
              Inspect mailboxes
            </div>
            <div className="text-[11px] text-[#5f6368] mt-0.5">
              Audit, open or delete any inbox
            </div>
          </Link>
        </div>
      </div>
    </>
  );
}
