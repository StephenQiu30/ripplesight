import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';

import { join } from 'node:path';
import assert from 'node:assert/strict';

function generate() {
  execFileSync(
    process.execPath,
    [
      join('node_modules', 'prisma', 'build', 'index.js'),
      'generate',
      '--config',
      'prisma.config.ts',
    ],
    { stdio: 'inherit' },
  );
  const folder = 'src/generated/prisma';
  const files = readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile())
    .map((f) => join(f.parentPath, f.name))
    .sort();
  assert.ok(files.includes(join(folder, 'client.ts')));
  return files.map((file) => [
    file,
    createHash('sha256').update(readFileSync(file)).digest('hex'),
  ]);
}
assert.deepEqual(
  generate(),
  generate(),
  'Prisma generated two different clients',
);
