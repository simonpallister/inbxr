import { NextResponse } from "next/server";
import { isInitialized } from "@/lib/settings";
import { checkDomainDns } from "@/lib/dns-check";

export const dynamic = "force-dynamic";

/**
 * Setup-wizard DNS verification. Pre-setup only; the admin console uses
 * /api/admin/settings/dns-check after setup.
 */
export async function GET(request: Request) {
  if (isInitialized()) {
    return NextResponse.json(
      { error: "Setup has already been completed", setupRequired: false },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(request.url);
  const domain = searchParams.get("domain") || "";
  const ip = searchParams.get("ip") || null;

  const result = await checkDomainDns(domain, ip);
  return NextResponse.json(result);
}
