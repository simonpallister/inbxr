import React from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getStaffOrAdminSessionFromCookies } from "@/lib/auth";
import { getAuthMode, isInitialized } from "@/lib/settings";
import { MailClientApp } from "@/components/MailClientApp";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  if (!isInitialized()) {
    redirect("/setup");
  }

  const cookieStore = await cookies();
  const session = getStaffOrAdminSessionFromCookies(cookieStore);

  return (
    <MailClientApp
      initialMailbox={null}
      initialStaffEmail={session?.open ? null : session?.email || null}
      initialAuthMode={getAuthMode()}
    />
  );
}
