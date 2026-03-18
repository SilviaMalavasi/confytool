#!/usr/bin/env node
const fs = require("fs");
const path = require("path");

function usage() {
  console.log(
    "Usage: node tools/scan_unused_models.js --workflows=<workflowsDir> --models=<modelsDir> [--out=<outPath>]",
  );
  // node tools/scan_unused_models.js --workflows=ComfyUI/user/default/workflows --models=ComfyUI/models --out=tools/scan_report_default_workflows.json
  process.exit(1);
}

function parseArgs() {
  const args = {};
  for (const a of process.argv.slice(2)) {
    const m = a.match(/^--([^=]+)=(.*)$/);
    if (m) args[m[1]] = m[2];
  }
  return args;
}

function walk(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  const list = fs.readdirSync(dir);
  for (const file of list) {
    const fp = path.join(dir, file);
    const stat = fs.statSync(fp);
    if (stat && stat.isDirectory()) results.push(...walk(fp));
    else results.push(fp);
  }
  return results;
}

function readText(fp) {
  try {
    return fs.readFileSync(fp, "utf8");
  } catch (e) {
    return "";
  }
}

function normalize(p) {
  return p.split(path.sep).join("/");
}

async function main() {
  const args = parseArgs();
  const workflowsDir = args.workflows || "user";
  const modelsDir = args.models || "models";
  const outPath = args.out || "scan_unused_models_report.json";

  const absWorkflows = path.resolve(workflowsDir);
  const absModels = path.resolve(modelsDir);

  if (!fs.existsSync(absWorkflows)) {
    console.error("Workflows folder not found:", absWorkflows);
    process.exit(2);
  }
  if (!fs.existsSync(absModels)) {
    console.error("Models folder not found:", absModels);
    process.exit(2);
  }

  console.log("Scanning workflows in", absWorkflows);
  console.log("Scanning models in", absModels);

  const modelFiles = walk(absModels).map((p) => ({
    abs: p,
    rel: normalize(path.relative(absModels, p)),
    name: path.basename(p),
    base: path.basename(p, path.extname(p)),
  }));

  const workflowsFiles = walk(absWorkflows).filter((f) => {
    const ext = path.extname(f).toLowerCase();
    return [".json", ".yaml", ".yml", ".txt", ".py", ".xml", ".html", ".conf", ".md"].includes(ext) || true;
  });

  const perWorkflow = {};
  const unique = new Set();

  // Prebuild searchable terms for each model
  const modelSearchTerms = modelFiles.map((m) => ({
    rel: m.rel,
    name: m.name,
    base: m.base,
  }));

  for (const wf of workflowsFiles) {
    const content = readText(wf);
    const found = new Set();
    for (const m of modelSearchTerms) {
      // check multiple forms: filename, basename, relative path
      if (!content) continue;
      if (
        content.includes(m.name) ||
        content.includes(m.base) ||
        content.includes(m.rel) ||
        content.includes("/" + m.rel) ||
        content.includes("\\" + m.rel)
      ) {
        found.add(m.rel);
        unique.add(m.rel);
      }
    }
    perWorkflow[normalize(path.relative(process.cwd(), wf))] = Array.from(found).sort();
  }

  const uniqueList = Array.from(unique).sort();
  const allModelRel = modelFiles.map((m) => m.rel).sort();
  const unused = allModelRel.filter((m) => !unique.has(m));

  // build model -> workflows mapping
  const modelToWorkflows = {};
  for (const [wf, files] of Object.entries(perWorkflow)) {
    for (const f of files) {
      modelToWorkflows[f] = modelToWorkflows[f] || [];
      modelToWorkflows[f].push(wf);
    }
  }

  const allModels = allModelRel.map((rel) => ({ rel, usedBy: (modelToWorkflows[rel] || []).slice().sort() }));

  const report = {
    generatedAt: new Date().toISOString(),
    workflowsDir: normalize(path.relative(process.cwd(), absWorkflows)),
    modelsDir: normalize(path.relative(process.cwd(), absModels)),
    workflows: perWorkflow,
    uniqueModels: uniqueList,
    allModels: allModels,
    unusedModels: unused,
  };

  fs.writeFileSync(outPath, JSON.stringify(report, null, 2), "utf8");
  console.log("Wrote JSON report to", path.resolve(outPath));

  // also write a text summary for quick reading
  const txt = [];
  txt.push("Scan generated: " + report.generatedAt);
  txt.push("Workflows scanned: " + Object.keys(perWorkflow).length);
  txt.push("Total models found on disk: " + allModelRel.length);
  txt.push("Unique models referenced by workflows: " + uniqueList.length);
  txt.push("Unused models (not referenced): " + unused.length);
  txt.push("");
  txt.push("--- Per-workflow referenced files ---");
  for (const [wf, files] of Object.entries(perWorkflow)) {
    txt.push("\n" + wf + ":");
    for (const f of files) txt.push(" - " + f);
  }
  txt.push("\n--- Unique referenced files ---");
  for (const f of uniqueList) txt.push(" - " + f);
  txt.push("\n--- All models (with workflows that reference them) ---");
  for (const m of allModels) {
    if (m.usedBy.length) txt.push(" - " + m.rel + "  (used by: " + m.usedBy.join(", ") + ")");
    else txt.push(" - " + m.rel + "  (unused)");
  }
  txt.push("\n--- Unused files on disk ---");
  for (const f of unused) txt.push(" - " + f);

  const txtPath = path.join(path.dirname(outPath), "scan_unused_models_report.txt");
  fs.writeFileSync(txtPath, txt.join("\n"), "utf8");
  console.log("Wrote text report to", path.resolve(txtPath));
}

main().catch((err) => {
  console.error(err);
  process.exit(3);
});
