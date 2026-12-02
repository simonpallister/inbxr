import { redirect } from "next/navigation";
import { isInitialized } from "@/lib/settings";

export const dynamic = "force-dynamic";

/** `/m` with no mailbox name goes home (or to setup on fresh installs). */
export default function MailboxBasePage() {
  if (!isInitialized()) {
    redirect("/setup");
  }
  redirect("/");
}
