export const MAILBOX_BASE_PATH = "/m";

const RESERVED_NAMES = new Set([
  "api",
  "admin",
  "setup",
  "_next",
  "favicon.ico",
  "favicon.png",
  "icon.svg",
  "icon.png",
  "apple-icon.png",
  "apple-touch-icon.png",
  "apple-touch-icon-precomposed.png",
  "robots.txt",
  "sitemap.xml",
  "manifest.json",
  "manifest.webmanifest",
  "site.webmanifest",
  "ads.txt",
  "app-ads.txt",
  "sellers.json",
  "security.txt",
  "humans.txt",
  ".well-known",
]);

const ASSET_EXTENSION_REGEX =
  /\.(?:txt|json|xml|js|mjs|cjs|css|map|ico|png|jpg|jpeg|gif|svg|webp|avif|woff|woff2|ttf|eot|otf|pdf|zip|gz|tar|php|asp|aspx|jsp|cgi|env|yml|yaml|toml|ini|log|sql|bak)$/i;

/**
 * Parses a mailbox identifier (from a URL segment, query value, or typed
 * input) into a normalized mailbox name. Returns "__all__" for catch-all
 * aliases ("all", "__all__", "*", "catch-all", "all@domain", "*@domain"),
 * a cleaned lowercase username (e.g. "jane.smith123"), or null if invalid.
 */
export function parseMailboxSegment(raw: string | null | undefined): string | null {
  if (!raw) return null;

  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    // ignore malformed URI encoding
  }

  const trimmed = decoded.trim().toLowerCase().replace(/^\/+|\/+$/g, "");
  if (!trimmed) return null;

  if (
    trimmed === "all" ||
    trimmed === "__all__" ||
    trimmed === "*" ||
    trimmed === "catch-all" ||
    trimmed === "catchall" ||
    trimmed.startsWith("all@") ||
    trimmed.startsWith("*@") ||
    trimmed.startsWith("__all__@")
  ) {
    return "__all__";
  }

  const withoutLeadingAt = trimmed.replace(/^@+/, "");
  const [localPart = ""] = withoutLeadingAt.split("@");
  const [baseMailbox = ""] = localPart.split("+");
  const cleaned = baseMailbox.replace(/[^a-z0-9._-]/g, "");

  if (
    !cleaned ||
    RESERVED_NAMES.has(cleaned) ||
    ASSET_EXTENSION_REGEX.test(cleaned)
  ) {
    return null;
  }

  return cleaned;
}

/**
 * Parses a URL pathname into a mailbox. Only `/m/{name}` paths are mailboxes
 * (catch-all: `/m/all`); everything else — including bare `/m` — returns
 * null so app routes and stray paths never create mailbox entries.
 */
export function parseMailboxPath(pathname: string | null | undefined): string | null {
  if (!pathname) return null;
  const normalized = pathname.replace(/\/+$/, "") || "/";
  if (!normalized.startsWith(`${MAILBOX_BASE_PATH}/`)) {
    return null;
  }
  const segment = normalized.slice(MAILBOX_BASE_PATH.length + 1).split("/")[0];
  return parseMailboxSegment(segment);
}

/**
 * Returns the canonical URL path for a given mailbox.
 */
export function getMailboxPath(mailbox: string): string {
  if (mailbox === "__all__" || mailbox === "all") {
    return `${MAILBOX_BASE_PATH}/all`;
  }
  return `${MAILBOX_BASE_PATH}/${encodeURIComponent(mailbox.toLowerCase())}`;
}

/**
 * Formats the browser tab title with the mailbox username first and Gmail-style unread count.
 */
export function formatMailboxTitle(
  mailbox: string | null | undefined,
  unreadCount = 0
): string {
  if (!mailbox) {
    return "inbxr";
  }
  const displayName = mailbox === "__all__" ? "all" : mailbox;
  if (unreadCount > 0) {
    return `${displayName} (${unreadCount}) - inbxr`;
  }
  return `${displayName} - inbxr`;
}
