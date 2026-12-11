// Runs every gate against dist/. Exit code 1 if any gate fails.
import path from 'node:path';
import { register } from '../src/register.js';
import { root } from './build.js';
import { runGates, overlap } from './checks.js';

const { total, failed, skipped } = await runGates(path.join(root, 'dist'), register);
console.log(`\n${total - failed.length - skipped}/${total} gates passed, ${failed.length} failed, ${skipped} skipped`);
console.log(`grammar-only pairs shared with the reference (allowed): ${overlap.common.join(', ') || 'none'}`);
process.exitCode = failed.length ? 1 : 0;
