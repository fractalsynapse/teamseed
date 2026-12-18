import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { designReferenceFile, type ApprovedFile } from "../packages/runtime/src/catalog-files.ts";

const root = new URL("../", import.meta.url);
const lock = JSON.parse(readFileSync(new URL("docs/contract-lock.json", root), "utf8"));
const required = ["docs/sitemap.yaml", "docs/openapi.yaml", "docs/mcp.yaml"];
if (lock.state !== "locked" || !/^[0-9a-f]{40}$/.test(lock.approvedRevision) ||
    Object.keys(lock.files).length !== required.length) {
  throw new Error("The approved Teamseed contract lock is incomplete.");
}
const git = existsSync(new URL(".git", root));
for (const path of required) {
  const actual = createHash("sha256").update(readFileSync(designReferenceFile(path.slice("docs/".length) as ApprovedFile))).digest("hex");
  if (actual !== lock.files[path]) {
    throw new Error(path + " differs from the approved contract. Human approval is required for an updated lock.");
  }
  if (git) {
    const approved = execFileSync("git", ["show", lock.approvedRevision + ":" + path], { cwd: fileURLToPath(root) });
    if (createHash("sha256").update(approved).digest("hex") !== actual) {
      throw new Error(path + " does not match the contract at the approved Git revision.");
    }
  }
}
console.log("Teamseed contracts match approved revision " + lock.approvedRevision.slice(0, 7));
