import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const lock = JSON.parse(readFileSync(new URL("docs/contract-lock.json", root), "utf8"));
const required = ["docs/sitemap.yaml", "docs/openapi.yaml", "docs/mcp.yaml"];
if (lock.state !== "locked" || !/^[0-9a-f]{40}$/.test(lock.approvedRevision) ||
    Object.keys(lock.files).length !== required.length) {
  throw new Error("The approved Teamseed contract lock is incomplete.");
}
for (const path of required) {
  const actual = createHash("sha256").update(readFileSync(new URL(path, root))).digest("hex");
  if (actual !== lock.files[path]) {
    throw new Error(path + " differs from the approved contract. Human approval is required for an updated lock.");
  }
}
console.log("Teamseed contracts match approved revision " + lock.approvedRevision.slice(0, 7));
