"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import type { MailboxSummary } from "@/lib/db";
import type { AuthMode } from "@/lib/settings";
import {
  parseMailboxSegment,
  parseMailboxPath,
  getMailboxPath,
  formatMailboxTitle,
} from "@/lib/mailbox-url";
import { LoginScreen } from "@/components/LoginScreen";
import { InboxShell } from "@/components/InboxShell";

interface MailClientAppProps {
  initialMailbox?: string | null;
  initialStaffEmail?: string | null;
  initialAuthMode?: AuthMode;
}

const RECENT_MAILBOXES_STORAGE_KEY = "inbxr_recent_mailboxes";
const MAX_RECENT_MAILBOXES = 20;

function loadLocalRecentMailboxes(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECENT_MAILBOXES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => parseMailboxSegment(String(item)))
      .filter((m): m is string => Boolean(m && m !== "__all__"));
  } catch {
    return [];
  }
}

function saveLocalRecentMailbox(mailbox: string): string[] {
  const clean = parseMailboxSegment(mailbox);
  const current = loadLocalRecentMailboxes();
  if (!clean || clean === "__all__") return current;

  const updated = [clean, ...current.filter((m) => m !== clean)].slice(
    0,
    MAX_RECENT_MAILBOXES
  );
  try {
    window.localStorage.setItem(
      RECENT_MAILBOXES_STORAGE_KEY,
      JSON.stringify(updated)
    );
  } catch {
    // ignore storage errors
  }
  return updated;
}

function resolveMailboxFromWindow(): string | null {
  if (typeof window === "undefined") return null;

  // Only /m/{name} paths are mailboxes — everything else (app routes, stray
  // crawler paths) is ignored.
  const parsedFromPath = parseMailboxPath(window.location.pathname);
  if (parsedFromPath) return parsedFromPath;

  const params = new URLSearchParams(window.location.search);
  const queryCandidate =
    params.get("mailbox") ||
    params.get("inbox") ||
    params.get("address") ||
    params.get("to");
  if (queryCandidate) {
    const parsedFromQuery = parseMailboxSegment(queryCandidate);
    if (parsedFromQuery) return parsedFromQuery;
  }

  return null;
}

export function MailClientApp({
  initialMailbox = null,
  initialStaffEmail = null,
  initialAuthMode = "open",
}: MailClientAppProps) {
  const [staffEmail, setStaffEmail] = useState<string | null>(
    initialStaffEmail
  );
  const [authMode, setAuthMode] = useState<AuthMode>(initialAuthMode);
  const [activeMailbox, setActiveMailbox] = useState<string | null>(
    initialMailbox
  );
  const [hydrated, setHydrated] = useState(Boolean(initialMailbox));
  const [domain, setDomain] = useState("");
  const [serverMailboxes, setServerMailboxes] = useState<MailboxSummary[]>([]);
  const [localRecentNames, setLocalRecentNames] = useState<string[]>([]);
  const [allUnreadCount, setAllUnreadCount] = useState(0);
  const [allTotalCount, setAllTotalCount] = useState(0);

  /** Whether the client can proceed to inbox selection at all. */
  const canEnter =
    authMode === "open" ? true : Boolean(staffEmail);

  const fetchMailboxes = useCallback(async () => {
    try {
      const res = await fetch("/api/mailboxes");
      if (res.status === 401) {
        setStaffEmail(null);
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      if (data.domain) setDomain(data.domain);
      setServerMailboxes(data.mailboxes || []);
      setAllUnreadCount(Number(data.allUnreadCount || 0));
      setAllTotalCount(Number(data.allTotalCount || 0));
    } catch {
      // ignore initial fetch error
    }
  }, []);

  useEffect(() => {
    const fromUrl = resolveMailboxFromWindow() ?? initialMailbox;
    const initialRecents =
      fromUrl && fromUrl !== "__all__"
        ? saveLocalRecentMailbox(fromUrl)
        : loadLocalRecentMailboxes();
    setLocalRecentNames(initialRecents);

    if (fromUrl) {
      setActiveMailbox(fromUrl);
      const canonicalPath = getMailboxPath(fromUrl);
      const hasAuthError = new URLSearchParams(window.location.search).has(
        "auth_error"
      );
      if (
        !hasAuthError &&
        (window.location.pathname !== canonicalPath ||
          window.location.search !== "")
      ) {
        window.history.replaceState(null, "", canonicalPath);
      }
    } else {
      setActiveMailbox(null);
      if (window.location.pathname.startsWith("/m")) {
        window.history.replaceState(null, "", "/");
      }
    }

    fetch("/api/auth/session")
      .then((r) => r.json())
      .then((d) => {
        if (d?.domain) setDomain(d.domain);
        if (d?.authMode) setAuthMode(d.authMode);
        if (d?.authenticated && d?.email && !d?.open) {
          setStaffEmail(d.email);
          fetchMailboxes();
        } else if (d?.open) {
          // Open access mode: no personal session, but entry is allowed.
          setStaffEmail(null);
          fetchMailboxes();
        }
      })
      .catch(() => {});
    setHydrated(true);
  }, [initialMailbox, fetchMailboxes]);

  useEffect(() => {
    const handlePopState = () => {
      const fromUrl = resolveMailboxFromWindow();
      setActiveMailbox(fromUrl);
      if (fromUrl && fromUrl !== "__all__") {
        setLocalRecentNames(saveLocalRecentMailbox(fromUrl));
      }
      if (staffEmail || authMode === "open") {
        fetchMailboxes();
      }
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [staffEmail, authMode, fetchMailboxes]);

  useEffect(() => {
    if (!activeMailbox || !(staffEmail || authMode === "open")) {
      document.title = formatMailboxTitle(null, 0);
    }
  }, [activeMailbox, staffEmail, authMode]);

  const handleLoginOrSwitch = async (username: string) => {
    const target =
      parseMailboxSegment(username) ??
      (username === "__all__" ? "__all__" : username.toLowerCase());
    const targetPath = getMailboxPath(target);
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, "", targetPath);
    }
    setActiveMailbox(target);
    if (target !== "__all__") {
      setLocalRecentNames(saveLocalRecentMailbox(target));
    }
    await fetchMailboxes();
  };

  const handleCloseInbox = () => {
    if (window.location.pathname !== "/") {
      window.history.pushState(null, "", "/");
    }
    setActiveMailbox(null);
    document.title = formatMailboxTitle(null, 0);
    if (staffEmail || authMode === "open") {
      fetchMailboxes();
    }
  };

  const handleStaffAuthenticated = async (verifiedEmail: string) => {
    setStaffEmail(verifiedEmail);
    await fetchMailboxes();
  };

  const handleStaffSignOut = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // ignore
    }
    setStaffEmail(null);
    setActiveMailbox(null);
    if (window.location.pathname !== "/") {
      window.history.pushState(null, "", "/");
    }
    document.title = formatMailboxTitle(null, 0);
  };

  // Combine browser-local recent mailboxes with live server counts
  const mailboxesForDropdown = useMemo<MailboxSummary[]>(() => {
    const countsByUsername = new Map<string, MailboxSummary>();
    for (const m of serverMailboxes) {
      countsByUsername.set(m.username.toLowerCase(), m);
    }

    const orderedNames = [...localRecentNames];
    if (
      activeMailbox &&
      activeMailbox !== "__all__" &&
      !orderedNames.includes(activeMailbox)
    ) {
      orderedNames.unshift(activeMailbox);
    }

    return orderedNames.map((name) => {
      const serverStats = countsByUsername.get(name.toLowerCase());
      return {
        username: name,
        unreadCount: serverStats?.unreadCount ?? 0,
        totalCount: serverStats?.totalCount ?? 0,
        lastAccessedAt: serverStats?.lastAccessedAt ?? "",
      };
    });
  }, [localRecentNames, serverMailboxes, activeMailbox]);

  if (!hydrated) {
    return <div className="h-screen w-screen bg-[#f0f4f9]" />;
  }

  if (!canEnter || !activeMailbox) {
    return (
      <LoginScreen
        domain={domain}
        staffEmail={staffEmail}
        authMode={authMode}
        pendingMailbox={canEnter ? null : activeMailbox}
        onAuthenticated={handleStaffAuthenticated}
        onStaffSignOut={handleStaffSignOut}
        onLogin={handleLoginOrSwitch}
      />
    );
  }

  return (
    <InboxShell
      currentMailbox={activeMailbox}
      domain={domain}
      staffEmail={staffEmail}
      mailboxes={mailboxesForDropdown}
      allUnreadCount={allUnreadCount}
      allTotalCount={allTotalCount}
      onSwitchMailbox={handleLoginOrSwitch}
      onLogout={handleCloseInbox}
      onStaffSignOut={staffEmail ? handleStaffSignOut : undefined}
      onRefreshMailboxes={fetchMailboxes}
    />
  );
}
