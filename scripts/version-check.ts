// Run with: node --no-warnings scripts/version-check.ts
import assert from "node:assert/strict";
import { formatVersion } from "../src/lib/version.ts";

assert.equal(formatVersion("1.1.4", false), "v1.1.4");
assert.equal(formatVersion("1.1.4", true), "v1.1.4 (development)");
assert.equal(formatVersion("2.0.0-beta.1", false), "v2.0.0-beta.1");
assert.equal(formatVersion(undefined, false), "Unversioned build");
assert.equal(formatVersion("", false), "Unversioned build");
assert.equal(formatVersion("  ", true), "Unversioned build (development)");
assert.equal(formatVersion(" 1.1.4 ", false), "v1.1.4");

console.log("Version checks passed.");
