import { version } from "../../../../../package.json";
import { formatVersion } from "@/lib/version";

const PROJECT_URL = "https://github.com/simonpallister/inbxr";
const PROJECT_LINKS = [
  { label: "GitHub repository", path: "", description: "Source code and contributions" },
  { label: "Release notes", path: "/releases", description: "What's changed in each release" },
  { label: "Documentation", path: "/tree/main/docs", description: "Deployment, configuration, and usage guides" },
  { label: "Report a bug or request a feature", path: "/issues", description: "Get help and share ideas" },
  { label: "MIT License", path: "/blob/main/LICENSE", description: "Copyright © 2026 Simon Pallister" },
];

export default function AdminSettingsAboutPage() {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-[#1f1f1f]">About inbxr</h2>
        <p className="text-xs text-[#444746] mt-0.5">
          Version information and project resources.
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-[#e1e5ea] p-5 space-y-4">
        <div>
          <h3 className="text-xl font-semibold tracking-tight text-[#1f1f1f]">inbxr</h3>
          <p className="text-xs text-[#5f6368] mt-1">
            Self-hosted catch-all webmail for live email &amp; martech demos.
          </p>
        </div>
        <dl className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs">
          <dt className="font-medium text-[#5f6368]">Installed version</dt>
          <dd className="font-mono text-[#0b57d0]">
            {formatVersion(version, process.env.NODE_ENV === "development")}
          </dd>
        </dl>
      </div>

      <div className="bg-white rounded-2xl border border-[#e1e5ea] p-5">
        <h3 className="text-sm font-semibold text-[#1f1f1f] mb-2">Project resources</h3>
        <ul className="divide-y divide-[#f1f3f4]">
          {PROJECT_LINKS.map((link) => (
            <li key={link.label} className="py-3">
              <a
                href={`${PROJECT_URL}${link.path}`}
                className="text-xs font-medium text-[#0b57d0] hover:underline rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0b57d0]"
              >
                {link.label}
              </a>
              <p className="text-[11px] text-[#5f6368] mt-1">{link.description}</p>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
