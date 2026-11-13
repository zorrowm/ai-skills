#!/usr/bin/env node
// Read-only template checks. Parse configuration as syntax; never execute it.
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { resolve, join, relative } from "node:path";
import { createRequire } from "node:module";

function parseArgs(args) {
  const options = {};
  for (let i = 0; i < args.length; i += 2) {
    const key = args[i];
    if (!["--template", "--project"].includes(key) || !args[i + 1] || options[key]) {
      throw new Error("Use --template <absolute path> --project <absolute path>.");
    }
    options[key] = resolve(args[i + 1]);
  }
  if (!options["--template"] || !options["--project"]) {
    throw new Error("Use --template <absolute path> --project <absolute path>.");
  }
  for (const root of Object.values(options)) {
    if (!existsSync(join(root, "src")) || !existsSync(join(root, "public"))) {
      throw new Error("Both roots must contain src and public directories.");
    }
  }
  return options;
}

function directoryNames(root) {
  return readdirSync(join(root, "src"), { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => entry.name).sort();
}

function filesUnder(root, current = root) {
  const files = new Map();
  for (const entry of readdirSync(current, { withFileTypes: true })) {
    const full = join(current, entry.name);
    if (entry.isSymbolicLink()) throw new Error("Symbolic links cannot be compared as template files.");
    if (entry.isDirectory()) {
      for (const [name, data] of filesUnder(root, full)) files.set(name, data);
    } else if (entry.isFile()) {
      files.set(relative(root, full).replaceAll("\\", "/"), readFileSync(full));
    }
  }
  return files;
}

function configKeys(ts, file) {
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"),
    ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  if (source.parseDiagnostics.length) throw new Error("SysConfig.js has syntax errors; static check unavailable.");
  const roots = source.statements.filter(ts.isVariableStatement)
    .flatMap(s => [...s.declarationList.declarations])
    .filter(d => ts.isIdentifier(d.name) && d.name.text === "SysConfig");
  if (roots.length !== 1 || !roots[0].initializer ||
      !ts.isObjectLiteralExpression(roots[0].initializer)) {
    throw new Error("Expected one object-literal SysConfig declaration; static check unavailable.");
  }
  const keys = new Set();
  function visit(node, prefix) {
    // Parenthesized literals are still statically inspectable.
    if (ts.isParenthesizedExpression(node)) return visit(node.expression, prefix);
    if (ts.isObjectLiteralExpression(node)) {
      const seen = new Set();
      for (const property of node.properties) {
        if (!ts.isPropertyAssignment(property) ||
            !(ts.isIdentifier(property.name) || ts.isStringLiteral(property.name) ||
              ts.isNumericLiteral(property.name))) {
          throw new Error("SysConfig uses spread, dynamic keys, shorthand, or methods; static check unavailable.");
        }
        const key = property.name.text;
        if (seen.has(key)) throw new Error("SysConfig has duplicate keys; static check unavailable.");
        seen.add(key);
        const name = prefix + "/" + key.replaceAll("~", "~0").replaceAll("/", "~1");
        keys.add(name);
        visit(property.initializer, name);
      }
    } else if (ts.isArrayLiteralExpression(node)) {
      node.elements.forEach((element, index) => {
        if (ts.isSpreadElement(element)) throw new Error("SysConfig has an array spread; static check unavailable.");
        const name = prefix + "/" + index;
        keys.add(name);
        visit(element, name);
      });
    }
  }
  visit(roots[0].initializer, "");
  return keys;
}

function check(template, project) {
  const failures = [];
  const templateDirs = directoryNames(template);
  const projectDirs = directoryNames(project);
  for (const name of templateDirs) {
    if (!projectDirs.includes(name)) failures.push("Missing src directory: " + name);
  }
  for (const name of projectDirs) {
    if (!templateDirs.includes(name)) failures.push("Unexpected src directory: " + name);
  }
  const templateIndex = join(template, "index.html");
  if (!existsSync(templateIndex)) throw new Error("Template index.html is missing.");
  const projectIndex = join(project, "index.html");
  if (!existsSync(projectIndex) || !readFileSync(templateIndex).equals(readFileSync(projectIndex))) {
    failures.push("index.html differs from template.");
  }
  const templateCSS = join(template, "public", "css");
  if (!existsSync(templateCSS)) throw new Error("Template public/css is missing.");
  const projectCSS = join(project, "public", "css");
  const expected = filesUnder(templateCSS);
  const actual = existsSync(projectCSS) ? filesUnder(projectCSS) : new Map();
  if (!existsSync(projectCSS)) failures.push("Missing public/css directory.");
  for (const [name, bytes] of expected) {
    if (!actual.has(name)) failures.push("Missing public/css file: " + name);
    else if (!bytes.equals(actual.get(name))) failures.push("Changed public/css file: " + name);
  }
  for (const name of actual.keys()) {
    if (!expected.has(name)) failures.push("Unexpected public/css file: " + name);
  }
  const templateConfig = join(template, "public", "SysConfig.js");
  if (!existsSync(templateConfig)) throw new Error("Template SysConfig.js is missing.");
  const requireFromTemplate = createRequire(join(template, "package.json"));
  let ts;
  try { ts = requireFromTemplate("typescript"); }
  catch { throw new Error("Template TypeScript dependency is unavailable; no packages were installed."); }
  const expectedKeys = configKeys(ts, templateConfig);
  const projectConfig = join(project, "public", "SysConfig.js");
  if (!existsSync(projectConfig)) failures.push("Missing public/SysConfig.js.");
  else {
    const actualKeys = configKeys(ts, projectConfig);
    for (const name of expectedKeys) {
      if (!actualKeys.has(name)) failures.push("Missing SysConfig item: " + name);
    }
  }
  return failures;
}

try {
  const options = parseArgs(process.argv.slice(2));
  for (const root of Object.values(options)) {
    if (!statSync(join(root, "src")).isDirectory() || !statSync(join(root, "public")).isDirectory()) {
      throw new Error("src and public must be directories.");
    }
  }
  const failures = check(options["--template"], options["--project"]);
  process.stdout.write(JSON.stringify({
    status: failures.length ? "fail" : "pass",
    scope: "src directories, index.html, public/css, declared SysConfig keys only",
    failures
  }, null, 2) + "\n");
  process.exitCode = failures.length ? 1 : 0;
} catch (error) {
  process.stdout.write(JSON.stringify({
    status: "unavailable",
    reason: error instanceof Error ? error.message : "Static check unavailable."
  }, null, 2) + "\n");
  process.exitCode = 2;
}
