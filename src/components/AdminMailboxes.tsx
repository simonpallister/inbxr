"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Search,
  RefreshCw,
  ExternalLink,
  Trash2,
  ChevronLeft,
  ChevronRight,
  X,
} from "lucide-react";
import type { AdminMailboxRow } from "@/lib/db";
import { getMailboxPath } from "@/lib/mailbox-url";

function formatRelativeTime(iso: string | null): string {
  if (!iso) return "Never";
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return iso;

  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays}d ago`;

  return new Date(ts).toLocaleDateString();
}

export function AdminMailboxes() {
  const [domain, setDomain] = useState("");
  const [mailboxes, setMailboxes] = useState<AdminMailboxRow[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [totalPages, setTotalPages] = useState(1);
  const [totalMailboxes, setTotalMailboxes] = useState(0);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<"recent" | "total" | "unread" | "alpha">(
    "recent"
  );
  const [includeEmpty, setIncludeEmpty] = useState(false);
  const [loading, setLoading] = useState(false);
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<string | null>(
    null
  );
  const [deletingUser, setDeletingUser] = useState<string | null>(null);

  const fetchMailboxes = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
        search,
        sort,
        includeEmpty: includeEmpty ? "1" : "0",
      });

      const res = await fetch(`/api/admin/mailboxes?${params.toString()}`);
      if (res.status === 401) {
        // Session vanished — re-render so the layout shows the sign-in view.
        window.location.reload();
        return;
      }
      if (!res.ok) return;

      const data = await res.json();
      setDomain(data.domain || "");
      setMailboxes(data.mailboxes || []);
      setTotalMailboxes(Number(data.totalMailboxes || 0));
      setTotalPages(Number(data.totalPages || 1));
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, search, sort, includeEmpty]);

  useEffect(() => {
    fetchMailboxes();
  }, [fetchMailboxes]);

  const handleDeleteMailbox = async (username: string) => {
    setDeletingUser(username);
    try {
      const res = await fetch(
        `/api/admin/mailboxes?mailbox=${encodeURIComponent(username)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        setConfirmDeleteUser(null);
        await fetchMailboxes();
      }
    } finally {
      setDeletingUser(null);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-[#e1e5ea] shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden">
      {/* Toolbar */}
      <div className="p-4 border-b border-[#e1e5ea] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-1 min-w-[240px] max-w-md bg-[#f0f4f9] rounded-full px-3.5 py-2">
          <Search className="w-4 h-4 text-[#5f6368] shrink-0" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Filter mailboxes by username..."
            className="w-full bg-transparent text-xs text-[#1f1f1f] placeholder-[#5f6368] focus:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setPage(1);
              }}
              className="text-[#5f6368] hover:text-[#1f1f1f] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="inline-flex items-center gap-1.5 text-xs text-[#444746] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeEmpty}
              onChange={(e) => {
                setIncludeEmpty(e.target.checked);
                setPage(1);
              }}
              className="rounded border-[#747775] text-[#0b57d0] focus:ring-[#0b57d0]"
            />
            <span>Include empty visited mailboxes</span>
          </label>

          <select
            value={sort}
            onChange={(e) => {
              setSort(
                e.target.value as "recent" | "total" | "unread" | "alpha"
              );
              setPage(1);
            }}
            className="text-xs border border-[#dadce0] rounded-full px-3 py-1.5 bg-white text-[#3c4043] focus:outline-none focus:border-[#0b57d0]"
          >
            <option value="recent">Sort: Most Recent</option>
            <option value="total">Sort: Most Emails</option>
            <option value="unread">Sort: Most Unread</option>
            <option value="alpha">Sort: Alphabetical (A–Z)</option>
          </select>

          <button
            type="button"
            onClick={fetchMailboxes}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#dadce0] bg-white hover:bg-[#f8fafd] text-xs font-medium text-[#3c4043] cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
            />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#f8fafd] border-b border-[#e1e5ea] text-[11px] font-semibold uppercase tracking-wider text-[#5f6368]">
              <th className="py-3 px-4">Mailbox</th>
              <th className="py-3 px-4 text-center">Unread</th>
              <th className="py-3 px-4 text-center">Read</th>
              <th className="py-3 px-4 text-center">Total (Inbox)</th>
              <th className="py-3 px-4">Last Activity</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#f1f3f4] text-sm">
            {mailboxes.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="py-12 px-4 text-center text-xs text-[#5f6368]"
                >
                  {loading
                    ? "Loading mailboxes..."
                    : "No mailboxes match your current filter."}
                </td>
              </tr>
            ) : (
              mailboxes.map((row) => {
                const inboxHref = getMailboxPath(row.username);
                const lastActivity = row.lastEmailAt || row.lastAccessedAt;
                const isConfirming = confirmDeleteUser === row.username;

                return (
                  <tr
                    key={row.username}
                    className="hover:bg-[#f8fafd] transition-colors"
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-[#e8f0fe] text-[#0b57d0] font-semibold text-xs flex items-center justify-center shrink-0">
                          {row.username.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <a
                            href={inboxHref}
                            className="font-semibold text-[#1f1f1f] hover:text-[#0b57d0] hover:underline font-mono text-xs sm:text-sm"
                          >
                            {row.username}
                          </a>
                          <div className="text-[11px] text-[#5f6368] font-mono">
                            {row.username}@{domain}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-4 text-center">
                      {row.unreadCount > 0 ? (
                        <span className="inline-flex items-center justify-center min-w-[28px] px-2 py-0.5 rounded-full bg-[#0b57d0] text-white text-xs font-semibold">
                          {row.unreadCount}
                        </span>
                      ) : (
                        <span className="text-xs text-[#8e918f]">0</span>
                      )}
                    </td>

                    <td className="py-3 px-4 text-center">
                      {row.readCount > 0 ? (
                        <span className="inline-flex items-center justify-center min-w-[28px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-medium">
                          {row.readCount}
                        </span>
                      ) : (
                        <span className="text-xs text-[#8e918f]">0</span>
                      )}
                    </td>

                    <td className="py-3 px-4 text-center">
                      <span className="font-semibold text-xs text-[#1f1f1f]">
                        {row.totalInboxCount}
                      </span>
                      {row.trashCount > 0 && (
                        <span className="ml-1.5 text-[11px] text-[#5f6368]">
                          (+{row.trashCount} trash)
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-4 text-xs text-[#444746]">
                      <div>{formatRelativeTime(lastActivity)}</div>
                      {lastActivity && (
                        <div className="text-[10px] text-[#8e918f]">
                          {new Date(lastActivity).toLocaleString()}
                        </div>
                      )}
                    </td>

                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        <a
                          href={inboxHref}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#e8f0fe] hover:bg-[#d3e3fd] text-[#0b57d0] text-xs font-medium transition-colors"
                        >
                          <span>Open Inbox</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>

                        {!isConfirming ? (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteUser(row.username)}
                            title={`Delete ${row.username} mailbox`}
                            className="p-1.5 rounded-full text-[#5f6368] hover:text-[#b3261e] hover:bg-red-50 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        ) : (
                          <div className="inline-flex items-center gap-1 bg-red-50 border border-red-200 rounded-full px-2 py-1">
                            <button
                              type="button"
                              disabled={deletingUser === row.username}
                              onClick={() => handleDeleteMailbox(row.username)}
                              className="text-[11px] font-semibold text-[#b3261e] hover:underline px-1 cursor-pointer"
                            >
                              {deletingUser === row.username
                                ? "..."
                                : "Confirm"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteUser(null)}
                              className="text-[11px] text-[#5f6368] hover:text-[#1f1f1f] px-1 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      <div className="px-4 py-3 bg-[#f8fafd] border-t border-[#e1e5ea] flex flex-wrap items-center justify-between gap-3 text-xs text-[#444746]">
        <div>
          Showing{" "}
          <span className="font-semibold text-[#1f1f1f]">
            {mailboxes.length === 0 ? 0 : (page - 1) * pageSize + 1}
          </span>{" "}
          to{" "}
          <span className="font-semibold text-[#1f1f1f]">
            {(page - 1) * pageSize + mailboxes.length}
          </span>{" "}
          of{" "}
          <span className="font-semibold text-[#1f1f1f]">{totalMailboxes}</span>{" "}
          mailboxes
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page <= 1 || loading}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#dadce0] bg-white hover:bg-[#f1f3f4] disabled:opacity-50 text-xs font-medium cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Previous</span>
          </button>
          <span className="px-2 font-medium">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages || loading}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#dadce0] bg-white hover:bg-[#f1f3f4] disabled:opacity-50 text-xs font-medium cursor-pointer"
          >
            <span>Next</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
