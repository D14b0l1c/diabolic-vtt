#!/usr/bin/env node
// Assurance gate: the findings of docs/system-acceptance-plan.md against the security and performance suites.
//
//   node tools/ci/assurance-gate.js            every pull request: fails when a suite skips a test, or keeps a todo test
//                                              that does not name an open finding of the plan
//   node tools/ci/assurance-gate.js --release  a release: also fails while any critical or high finding is open
//
// A finding is open until its "Proposed fix" cell starts with "Fixed". An open finding is documented in the plan's Findings
// table and may keep a todo test that names its id; a test is never skipped. The report names the commit it is for
// (GITHUB_SHA, else git rev-parse HEAD) and, in GitHub Actions, is added to the job summary.
// Exits 0 when the gate passes, 1 when it does not, 2 on bad usage. Node built-ins only.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const ROOT = path.resolve(__dirname, "..", "..");
const PLAN = path.join("docs", "system-acceptance-plan.md");
const SUITES = [path.join("app", "tests", "security"), path.join("app", "tests", "performance")];
const BLOCKING = new Set(["critical", "high"]);

const cells = line => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map(c => c.trim());

// The rows of the "## Findings" table: { id, priority, open, finding }.
function parseFindings(markdown) {
  const text = String(markdown).replace(/\r\n/g, "\n");
  const start = text.search(/^## Findings[ \t]*$/m);
  if (start < 0) throw new Error("the plan has no \"## Findings\" section");
  const section = text.slice(start).split(/\n## /)[0];
  const rows = section.split("\n").filter(l => /^\s*\|/.test(l));
  if (rows.length < 2) throw new Error("the Findings section has no table");
  const head = cells(rows[0]).map(h => h.toLowerCase());
  const col = name => { const i = head.indexOf(name); if (i < 0) throw new Error(`the Findings table has no "${name}" column`); return i; };
  const id = col("id"), priority = col("priority"), fix = col("proposed fix"), finding = col("finding");
  return rows.slice(2).map(cells).filter(r => r[id]).map(r => ({
    id: r[id], priority: r[priority].toLowerCase(), open: !/^fixed\b/i.test(r[fix] || ""), finding: (r[finding] || "").slice(0, 120) }));
}

// Every skipped test, and every todo test that names no open finding, in the suites' test files.
function scanSuites(root, findings) {
  const open = new Set(findings.filter(f => f.open).map(f => f.id)), known = new Set(findings.map(f => f.id));
  const problems = [], todos = [];
  for (const dir of SUITES) {
    const abs = path.join(root, dir);
    if (!fs.existsSync(abs)) continue;
    for (const f of fs.readdirSync(abs).filter(f => f.endsWith(".test.js")).sort()) {
      const rel = path.join(dir, f).replace(/\\/g, "/"), lines = fs.readFileSync(path.join(abs, f), "utf8").split(/\r?\n/);
      lines.forEach((line, i) => {
        const at = `${rel}:${i + 1}`;
        if (/\bskip\s*:|\.skip\s*\(/.test(line)) problems.push(`${at}: a test is skipped; an unresolved finding is documented and kept as a todo test, never skipped`);
        if (/\.todo\s*\(|\btodo\s*:\s*(true|[^"'`\s])/.test(line)) problems.push(`${at}: a todo must be a string naming its finding (todo: "finding S5 is open")`);
        for (const [, why] of line.matchAll(/\btodo\s*:\s*["'`]([^"'`]*)["'`]/g)) {
          const ids = [...why.matchAll(/\b([A-Z]\d+)\b/g)].map(m => m[1]);
          if (!ids.length) problems.push(`${at}: todo "${why}" names no finding of ${PLAN.replace(/\\/g, "/")}`);
          for (const id of ids) {
            if (!known.has(id)) problems.push(`${at}: todo names ${id}, which is not in the Findings table`);
            else if (!open.has(id)) problems.push(`${at}: todo names ${id}, which is fixed: remove the todo mark`);
            else todos.push(`${at} (${id})`);
          }
        }
      });
    }
  }
  return { problems, todos };
}

function commitOf(root) {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA;
  try { return execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); }
  catch { return "unknown (not a git checkout)"; }
}

// The whole gate as data: { ok, commit, findings, blocking, problems, todos }.
function gate(root = ROOT, { release = false } = {}) {
  const findings = parseFindings(fs.readFileSync(path.join(root, PLAN), "utf8"));
  const { problems, todos } = scanSuites(root, findings);
  const blocking = findings.filter(f => f.open && BLOCKING.has(f.priority));
  const ok = problems.length === 0 && (!release || blocking.length === 0);
  return { ok, release, commit: commitOf(root), findings, blocking, problems, todos };
}

function report(r) {
  const out = [`Assurance gate (${r.release ? "release" : "pull request"}) for commit ${r.commit}`];
  const open = r.findings.filter(f => f.open);
  out.push(`Findings: ${r.findings.length}, open: ${open.length ? open.map(f => `${f.id} (${f.priority})`).join(", ") : "none"}`);
  for (const t of r.todos) out.push(`todo  ${t}`);
  for (const f of r.blocking) out.push(`${r.release ? "FAIL" : "note"}  ${f.id} (${f.priority}) is open: ${r.release ? "it blocks a release" : "it will block a release"}`);
  for (const p of r.problems) out.push(`FAIL  ${p}`);
  out.push(r.ok ? "GATE PASSED" : "GATE FAILED");
  return out.join("\n");
}

function main(argv) {
  const release = argv.includes("--release");
  if (argv.some(a => a !== "--release")) { console.error("usage: node tools/ci/assurance-gate.js [--release]"); return 2; }
  let r;
  try { r = gate(ROOT, { release }); } catch (e) { console.error("FAIL  " + e.message); return 1; }
  const text = report(r);
  (r.ok ? console.log : console.error)(text);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, "```\n" + text + "\n```\n");
  return r.ok ? 0 : 1;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));
module.exports = { parseFindings, scanSuites, gate, report, main, PLAN };
