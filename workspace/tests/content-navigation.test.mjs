import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve, relative, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../content/', import.meta.url));
const pageExtension = /\.mdx?$/;

async function checkDirectory(directory, numbered) {
  const entries = await readdir(directory, { withFileTypes: true });
  const folders = entries.filter((entry) => entry.isDirectory());
  const pages = new Set(folders.map((entry) => entry.name));
  const ids = new Set();
  for (const entry of entries.filter((e) => pageExtension.test(e.name))) {
    pages.add(entry.name.replace(pageExtension, ''));
    if (!numbered) continue;
    const id = entry.name.match(/^(\d{2})-/)?.[1];
    assert.ok(id && !ids.has(id), entry.name);
    ids.add(id);
  }
  const meta = JSON.parse(await readFile(join(directory, 'meta.json'), 'utf8'));
  assert.deepEqual([...pages].sort(), [...meta.pages].sort(), directory);
  for (const page of meta.pages ?? [])
    assert.ok(page === '...' || pages.has(page), page);
  for (const folder of folders) {
    await checkDirectory(join(directory, folder.name), true);
  }
}

test('Workspace document numbers are unique and explicit navigation resolves', async () => {
  await checkDirectory(root, false);
});

test('modular index covers all active module documents', async () => {
  const home = await readFile(join(root, 'index.mdx'), 'utf8');
  const entries = await readdir(root, { withFileTypes: true });
  const moduleDirs = entries
    .filter((e) => e.isDirectory() && /^\d{2}-/.test(e.name))
    .map((e) => e.name)
    .sort();
  assert.ok(
    moduleDirs.length > 0,
    'at least one numbered module directory must exist',
  );
  const collectFiles = async (dir, prefix) => {
    const list = [];
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        list.push(
          ...(await collectFiles(
            join(dir, entry.name),
            `${prefix}/${entry.name}`,
          )),
        );
      } else if (pageExtension.test(entry.name)) {
        list.push(`${prefix}/${entry.name}`);
      }
    }
    return list;
  };
  for (const dir of moduleDirs) {
    const files = await collectFiles(join(root, dir), dir);
    for (const target of files) {
      assert.ok(home.includes(`](${target})`), `index.mdx missing ${target}`);
    }
  }
});

const workspace = resolve(root, '..');
const repository = dirname(workspace);
const read = (file) => readFileSync(file, 'utf8').replaceAll('\r', '');

test('design documents have valid ownership and status frontmatter', () => {
  const moduleDirs = readdirSync(root, { withFileTypes: true })
    .filter((e) => e.isDirectory() && /^\d{2}-/.test(e.name))
    .map((e) => e.name);
  for (const dir of moduleDirs) {
    const designDir = join(root, dir, 'design');
    if (!existsSync(designDir)) continue;
    for (const file of readdirSync(designDir)) {
      if (!pageExtension.test(file)) continue;
      const body = read(join(designDir, file));
      const header = body.match(/^---\n([\s\S]*?)\n---\n/)?.[1] ?? '';
      assert.match(header, /^owner: [a-z][a-z-]*$/m, `${dir}/design/${file}`);
      assert.match(
        header,
        /^status: (baseline|draft|accepted|migrating|active|archived)$/m,
        `${dir}/design/${file}`,
      );
    }
  }
});

function anchors(body) {
  const ids = new Set(
    [...body.matchAll(/\bid=["']([^"']+)["']/g)].map((m) => m[1]),
  );
  for (const [, heading] of body.matchAll(/^#{1,6}\s+(.+)$/gm)) {
    const slug = heading
      .toLowerCase()
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[^\p{L}\p{N}_ -]/gu, '')
      .replaceAll(' ', '-');
    ids.add(slug);
  }
  return ids;
}

test('local Markdown destinations and design anchors resolve', () => {
  const files = [
    'README.md',
    'AGENTS.md',
    'CLAUDE.md',
    'workspace/BACKLOG.md',
    'workspace/AGENTS.md',
    'workspace/README.md',
    'workspace/public/design/workspace/guide.archify.md',
    'workspace/PROJECT.md',
    'workspace/ARCHITECTURE.md',
  ].map((file) => join(repository, file));

  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const target = join(dir, entry.name);
      if (entry.isDirectory()) walk(target);
      else if (pageExtension.test(entry.name)) files.push(target);
    }
  };
  walk(root);

  const missing = [];
  for (const file of files) {
    assert.ok(existsSync(file), file);
    const body = read(file).replace(/```[\s\S]*?```/g, '');
    for (const [, raw] of body.matchAll(/\]\(([^)]+)\)/g)) {
      const target = raw.trim().split(/\s+/)[0];
      if (!target || /^(https?:|mailto:|#)/.test(target)) continue;
      const [filePart, hash] = target.split('#');
      const resolved = filePart.startsWith('/')
        ? join(workspace, 'public', filePart)
        : resolve(dirname(file), filePart);
      if (!existsSync(resolved)) {
        missing.push(`${relative(repository, file)} -> ${target}`);
        continue;
      }
      if (hash && pageExtension.test(resolved)) {
        const destAnchors = anchors(read(resolved));
        if (!destAnchors.has(hash.toLowerCase()) && !destAnchors.has(hash)) {
          missing.push(
            `${relative(repository, file)} -> ${target} (missing #${hash})`,
          );
        }
      }
    }
  }
  assert.equal(missing.length, 0, missing.join('\n'));
});

test('领域顺序、知识地图、主合同与编号一致', () => {
  const home = read(join(root, 'index.mdx'));
  const guide = read(join(workspace, 'public/design/workspace/guide.html'));
  const domains = Array.from(
    home.matchAll(/^## (\d{2}) · (.+)$/gm),
    (m) => m[1] + '-' + m[2],
  );
  assert.deepEqual(
    domains,
    JSON.parse(read(join(root, 'meta.json'))).pages.slice(1),
  );
  assert.ok(
    domains.includes('01-AI工作区') && domains.includes('02-工程Harness'),
  );
  for (const target of home.matchAll(/\]\((\d{2}-.+?)\.md\)/g))
    assert.ok(guide.includes('href="/docs/' + target[1] + '"'), target[1]);
  for (const dir of domains) {
    const groups = ['requirement', 'design', 'prd', 'plan'];
    if (
      !groups.some((g) => existsSync(join(root, dir, g))) &&
      !['01-AI工作区', '02-工程Harness'].includes(dir)
    )
      continue;
    let prior;
    for (const group of groups) {
      const folder = join(root, dir, group);
      const names = readdirSync(folder)
        .filter((f) => pageExtension.test(f))
        .sort();
      assert.ok(names.length, folder);
      if (prior) assert.equal(names.length, prior.length, folder);
      names.forEach((name, i) => {
        const id = String(i).padStart(2, '0');
        assert.ok(name.startsWith(id + '-'), name);
        const body = read(join(folder, name));
        assert.ok(
          body.includes('# ' + name.slice(0, -3).replace('-', ' ') + '\n'),
          name,
        );
        if (prior)
          assert.ok(
            body.includes(
              '](../' +
                groups[groups.indexOf(group) - 1] +
                '/' +
                prior[i] +
                ')',
            ),
            name,
          );
        if (group === 'plan') assert.match(body, /^## SPEC$/m);
      });
      prior = names;
    }
  }
});

test('知识库正文只在 workspace 维护', () => {
  const names = execFileSync(
    'git',
    [
      'ls-files',
      '-z',
      '--cached',
      '--others',
      '--exclude-standard',
      '--',
      '*.md',
      '*.mdx',
      ':!workspace',
    ],
    { cwd: repository, encoding: 'utf8' },
  ).split('\0');
  const outside = names.filter(
    (name) =>
      name &&
      existsSync(join(repository, name)) &&
      !name.startsWith('backend/app/analysis/prompt_templates/') &&
      ![
        'AGENTS.md',
        'README.md',
        'CLAUDE.md',
        '.github/PULL_REQUEST_TEMPLATE.md',
        'backend/app/leaderboard/PROVENANCE.md',
        'backend/app/publication/PROVENANCE.md',
      ].includes(name),
  );
  assert.deepEqual(outside, []);
  assert.equal(
    read(join(repository, 'CLAUDE.md')).trim(),
    '@workspace/AGENTS.md',
  );
  for (const name of ['README.md', 'AGENTS.md']) {
    const body = read(join(repository, name));
    assert.match(body, /\]\(workspace\//);
    assert.doesNotMatch(body, /^## /m);
  }
});
