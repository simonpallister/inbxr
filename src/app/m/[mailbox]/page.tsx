import React from "react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getStaffOrAdminSessionFromCookies } from "@/lib/auth";
import { isInitialized } from "@/lib/settings";
import { listEmails } from "@/lib/db";
import { getAuthMode } from "@/lib/settings";
import {
  parseMailboxSegment,
  formatMailboxTitle,
} from "@/lib/mailbox-url";
import { MailClientApp } from "@/components/MailClientApp";

export const dynamic = "force-dynamic";

interface MailboxPageProps {
  params: Promise<{ mailbox: string }>;
}

export async function generateMetadata({
  params,
}: MailboxPageProps): Promise<Metadata> {
  const { mailbox } = await params;
  const parsed = parseMailboxSegment(mailbox);
  if (!parsed) {
    return { title: "inbxr" };
  }

  if (!isInitialized()) {
    return { title: "Setup – inbxr" };
  }

  const session = getStaffOrAdminSessionFromCookies(await cookies());
  if (!session) {
    return { title: "Sign in – inbxr" };
  }

  let unreadCount = 0;
  try {
    unreadCount = listEmails({ mailbox: parsed, folder: "inbox" }).unreadCount;
  } catch {
    // ignore db error during metadata generation
  }

  return {
    title: formatMailboxTitle(parsed, unreadCount),
  };
}

export default async function MailboxPage({ params }: MailboxPageProps) {
  if (!isInitialized()) {
    redirect("/setup");
  }

  const { mailbox } = await params;
  const parsed = parseMailboxSegment(mailbox);

  if (!parsed) {
    notFound();
  }

  const cookieStore = await cookies();
  const session = getStaffOrAdminSessionFromCookies(cookieStore);

  return (
    <MailClientApp
      initialMailbox={parsed}
      initialStaffEmail={session?.open ? null : session?.email || null}
      initialAuthMode={getAuthMode()}
    />
  );
}
