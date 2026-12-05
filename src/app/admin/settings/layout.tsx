import React from "react";
import { AdminSettingsNav } from "@/components/AdminChrome";

export default function AdminSettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-4">
      <AdminSettingsNav />
      {children}
    </div>
  );
}
