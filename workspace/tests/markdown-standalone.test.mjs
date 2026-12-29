import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile, readdir } from 'node:fs/promises';
import { createServer } from 'node:net';
import test from 'node:test';
import { setTimeout } from 'node:timers/promises';

const workspace = new URL('../', import.meta.url);

test('standalone docs prevent negotiated cache mixing and serve original Markdown', async (t) => {
  const socket = createServer().listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  const child = spawn(process.execPath, ['server.js'], {
    cwd: new URL('.next/standalone/', workspace),
    env: { ...process.env, HOSTNAME: '127.0.0.1', PORT: String(port) },
    stdio: 'inherit',
  });
  const exited = once(child, 'exit');
  t.after(async () => {
    child.kill();
    await exited;
  });
  const get = (path, accept = '*/*') =>
    fetch(`http://127.0.0.1:${port}${encodeURI(path)}`, {
      headers: { accept },
    });
  let html;
  for (let attempt = 0; ; attempt++) {
    try {
      html = await get('/docs/architecture', 'text/html');
      break;
    } catch (error) {
      if (attempt === 79 || child.exitCode !== null) throw error;
      await setTimeout(100);
    }
  }
  const markdown = await get('/docs/architecture', 'text/markdown');
  assert.match(html.headers.get('content-type'), /^text\/html/);
  assert.match(markdown.headers.get('content-type'), /^text\/markdown/);
  for (const response of [html, markdown]) {
    assert.equal(response.status, 200);
    const vary = response.headers.get('vary').toLowerCase().split(/,\s*/);
    if (!vary.includes('accept')) {
      assert.match(response.headers.get('cache-control'), /\bprivate\b/i);
      assert.match(response.headers.get('cache-control'), /\bno-store\b/i);
    }
    for (const field of [
      'rsc',
      'next-router-state-tree',
      'next-router-prefetch',
      'next-router-segment-prefetch',
    ]) {
      assert.ok(vary.includes(field), `missing ${field} in Vary: ${vary}`);
    }
  }
  await html.arrayBuffer();
  const processed = await markdown.text();
  const direct = await get('/llms.mdx/docs/architecture.md');
  assert.equal(direct.status, 200);
  assert.equal(await direct.text(), processed);

  const preview = await get('/og/docs/architecture/image.png');
  assert.equal(preview.status, 200);
  assert.match(preview.headers.get('content-type'), /^image\/png/);
  const png = Buffer.from(await preview.arrayBuffer());
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);

  const catalog = await get('/docs');
  assert.equal(catalog.status, 200);
  assert.match(await catalog.text(), /02 · 工程Harness/);
  const search = await get('/api/search?query=知识库访问需求');
  assert.equal(search.status, 200);
  assert.match(decodeURI(await search.text()), /知识库访问需求/);
  const topics = (
    await readdir(new URL('content/', workspace), { recursive: true })
  )
    .filter((f) => f.endsWith('.md'))
    .map((f) => f.replaceAll('\\', '/'));
  const topic = '01-AI工作区/design/00-Fumadocs发布设计.md';
  const processedTopic = await get(
    '/docs/' + topic.slice(0, -3),
    'text/markdown',
  );
  assert.equal(processedTopic.status, 200);
  assert.match(await processedTopic.text(), /Fumadocs发布设计/);
  for (const [url, file] of [
    ['/docs/architecture.md', 'ARCHITECTURE.md'],
    ['/docs.md', 'content/index.mdx'],
    ...topics.map((file) => ['/docs/' + file, 'content/' + file]),
    ['/docs/project.md', 'PROJECT.md'],
    ...['agents', 'readme', 'backlog'].map((name) => [
      '/docs/' + name + '.md',
      name.toUpperCase() + '.md',
    ]),
  ]) {
    const original = await get(url);
    assert.equal(original.status, 200);
    assert.match(original.headers.get('content-type'), /^text\/markdown/);
    assert.deepEqual(
      Buffer.from(await original.arrayBuffer()),
      await readFile(new URL(file, workspace)),
    );
  }
  assert.equal((await get('/docs/nonexistent.md')).status, 404);
  for (const path of ['/llms.txt', '/llms-full.txt']) {
    const index = await get(path);
    assert.equal(index.status, 200);
    assert.match(index.headers.get('content-type'), /^text\/plain/);
    const text = (await index.text()).replace(
      /(?:%[0-9A-F]{2})+/gi,
      decodeURIComponent,
    );
    assert.match(text, /architecture/);
    assert.ok(text.includes('知识库访问需求'));
    assert.ok(text.includes('代理执行边界'));
    if (path === '/llms.txt') {
      for (const slug of [
        'architecture',
        'project',
        'agents',
        'readme',
        'backlog',
      ])
        assert.ok(text.includes('/docs/' + slug + '.md'));
      for (const label of [
        '需求分析',
        '技术设计',
        '产品验收（PRD）',
        '实施计划',
      ])
        assert.ok(text.includes(label));
    }
  }
});

test('every topic renders with working internal links and fragment targets', async () => {
  const content = new URL('content/', workspace);
  const topics = (await readdir(content, { recursive: true })).filter((path) =>
    path.endsWith('.md'),
  );
  const routes = [
    '/docs',
    '/docs/project',
    '/docs/agents',
    '/docs/readme',
    '/docs/backlog',
    '/docs/architecture',
    ...topics.map((path) => '/docs/' + path.replaceAll('\\', '/').slice(0, -3)),
  ];
  const anchors = new Map();
  const links = [];
  for (const route of routes) {
    const html = await readFile(
      new URL('.next/server/app' + route + '.html', workspace),
      'utf8',
    );
    assert.ok(!html.includes('id="__next_error__"'), route);
    assert.equal((html.match(/<h1[ >]/g) ?? []).length, 1, route);
    anchors.set(
      route,
      new Set(Array.from(html.matchAll(/ id="([^"]+)"/g), (m) => m[1])),
    );
    for (const [, href] of html.matchAll(/<a [^>]*href="([^"]+)"/g)) {
      if (/^[a-z][a-z\d+.-]*:/i.test(href)) continue;
      const target = new URL(href, 'https://workspace.test' + route);
      if (
        target.origin !== 'https://workspace.test' ||
        target.pathname === '/' ||
        target.pathname.startsWith('/design/')
      )
        continue;
      links.push([
        route,
        decodeURI(target.pathname),
        decodeURIComponent(target.hash.slice(1)),
      ]);
    }
  }
  for (const [from, to, id] of links) {
    assert.ok(anchors.has(to), from + ' → ' + to);
    if (id) assert.ok(anchors.get(to).has(id), from + ' → ' + to + '#' + id);
  }
});
