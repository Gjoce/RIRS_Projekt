#!/usr/bin/env node
// PostToolUse hook (Claude Code): po urejanju .ts datoteke v backend/src, frontend/src ali mcp-server/src zažene oxlint
// samo na tej datoteki. Ob napakah izpiše izhod linterja na stderr in vrne kodo 2, da agent napako takoj vidi
// in jo popravi. Druge datoteke (dokumentacija, konfiguracija) preskoči.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

let input = {};
try {
  input = JSON.parse(readFileSync(0, 'utf8') || '{}');
} catch {
  process.exit(0);
}

const filePath = input.tool_input?.file_path;
if (typeof filePath !== 'string') process.exit(0);

const projectDir = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
const relative = path.relative(projectDir, path.resolve(projectDir, filePath)).split(path.sep).join('/');
const match = /^(backend|frontend|mcp-server)\/(src\/.+\.ts)$/.exec(relative);
if (!match) process.exit(0);

const [, pkg, fileInPkg] = match;
const pkgDir = path.join(projectDir, pkg);
const oxlint = path.join(pkgDir, 'node_modules', 'oxlint', 'bin', 'oxlint');
if (!existsSync(oxlint)) {
  console.error(`[lint-hook] oxlint ni nameščen v ${pkg}/ (zaženi npm ci); lint preskočen.`);
  process.exit(0);
}

const result = spawnSync(process.execPath, [oxlint, '--deny-warnings', fileInPkg], { cwd: pkgDir, encoding: 'utf8' });
if (result.status === 0) process.exit(0);

console.error(`[lint-hook] oxlint je našel napake v ${relative}:\n${result.stdout}${result.stderr}`);
process.exit(2);
