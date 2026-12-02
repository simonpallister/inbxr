import { NextResponse } from "next/server";
import { requireAdminAuth } from "@/lib/auth";
import { checkDomainDns } from "@/lib/dns-check";
import { getMailDomain } from "@/lib/settings";

export const dynamic = "force-dynamic";

/** Admin console DNS re-check for the configured mail domain. */
export async function GET(request: Request) {
  const auth = requireAdminAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  const { searchParams } = new URL(request.url);
  const domain = searchParams.get("domain") || getMailDomain();
  const ip = searchParams.get("ip") || null;

  const result = await checkDomainDns(domain, ip);
  return NextResponse.json(result);
}
