#!/usr/bin/env node
"use strict";

// Launcher for `npx huischeck`. HuisCheck is a Next.js app, so it needs a
// production build before it can serve. The build is done once, on first run,
// into the installed package directory and reused afterwards.

const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const args = process.argv.slice(2);

function run(cmd, cmdArgs, opts = {}) {
  const r = spawnSync(cmd, cmdArgs, {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, ...(opts.env || {}) },
    shell: process.platform === "win32",
  });
  return r.status === 0;
}

if (args.includes("--help") || args.includes("-h")) {
  console.log(`
HuisCheck - due-diligence reports on Dutch houses you are thinking of buying

Usage:
  npx huischeck init              Write a .env.local template here
  npx huischeck add-user <name>   Create a login (prompts for a password)
  npx huischeck                   Build if needed, then start on :3000
  npx huischeck --help            This message

First run:
  npx huischeck init
  # edit .env.local — you need a Gemini key and a Google Maps key
  npx huischeck add-user me
  npx huischeck

The first start compiles the app, which takes a minute or two. Later starts
are immediate.
`);
  process.exit(0);
}

if (args[0] === "init") {
  const target = path.join(process.cwd(), ".env.local");
  if (fs.existsSync(target)) {
    console.error(".env.local already exists here. Refusing to overwrite it.");
    process.exit(1);
  }
  fs.copyFileSync(path.join(root, ".env.example"), target);
  console.log(
    "Wrote .env.local — add your GEMINI_API_KEY and GOOGLE_MAPS_API_KEY, " +
    "then run: npx huischeck add-user <name>"
  );
  process.exit(0);
}

// Config and data are resolved against the directory you run from, so the same
// install can serve different projects.
const env = {
  DOTENV_CONFIG_PATH: path.join(process.cwd(), ".env.local"),
  HUISCHECK_DATA_DIR:
    process.env.HUISCHECK_DATA_DIR || path.join(process.cwd(), "data"),
};

if (args[0] === "add-user") {
  const name = args[1];
  if (!name) {
    console.error("Usage: npx huischeck add-user <username>");
    process.exit(1);
  }
  process.exit(run("node", ["scripts/add-user.mjs", name], { env }) ? 0 : 1);
}

// Build once, then reuse.
if (!fs.existsSync(path.join(root, ".next", "BUILD_ID"))) {
  console.log("First run: building HuisCheck. This takes a minute or two.\n");
  if (!run("npx", ["next", "build"], { env })) {
    console.error("\nBuild failed. Run it yourself from a git clone to see why.");
    process.exit(1);
  }
}

process.exit(run("npx", ["next", "start"], { env }) ? 0 : 1);
