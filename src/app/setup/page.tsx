import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getMailDomain, isInitialized } from "@/lib/settings";
import type { AuthMode, ReceiveMethod } from "@/lib/settings";
import { SetupWizard } from "@/components/SetupWizard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Setup – inbxr",
};

export default function SetupPage() {
  if (isInitialized()) {
    redirect("/");
  }

  const envSmtpSet = Boolean((process.env.SMTP_HOST || "").trim());
  return (
    <SetupWizard
      mailDomain={getMailDomain()}
      envDefaults={{
        authMode: (process.env.AUTH_MODE as AuthMode) || undefined,
        receiveMethod: (process.env.RECEIVE_METHOD as ReceiveMethod) || undefined,
        smtp: envSmtpSet
          ? {
              host: (process.env.SMTP_HOST || "").trim(),
              port: (process.env.SMTP_OUT_PORT || "587").trim(),
              secure: (process.env.SMTP_SECURE || "").trim() === "true",
              user: (process.env.SMTP_USER || "").trim(),
              pass: (process.env.SMTP_PASS || "").trim(),
              from: (process.env.SMTP_FROM || "").trim(),
            }
          : undefined,
      }}
    />
  );
}
