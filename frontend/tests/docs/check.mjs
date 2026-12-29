import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import GithubSlugger from "github-slugger";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import { visit } from "unist-util-visit";

const repoRoot = path.resolve(import.meta.dirname, "../../..");
const contentRoot = path.join(repoRoot, "workspace", "content");
const markdown = unified().use(remarkParse).use(remarkGfm);
const inside = (directory, file) =>
  file === directory || file.startsWith(directory + path.sep);
const text = (node) => node.value ?? (node.children ?? []).map(text).join("");
const body = (file) =>
  fs
    .readFileSync(file, "utf8")
    .replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, "");

const specificationFolders = ["requirement", "prd", "design", "plan"];

function checkSpecificationSet(root, fail) {
  // Plain Markdown workspaces remain valid; numbered product specifications
  // use one shared traceability key across all four handoff documents.
  if (
    !specificationFolders.some((folder) =>
      fs.existsSync(path.join(root, folder)),
    )
  )
    return;
  const counts = new Set();
  for (const folder of specificationFolders) {
    const directory = path.join(root, folder);
    if (!fs.existsSync(directory) || !fs.statSync(directory).isDirectory()) {
      fail(directory, "缺少规格目录");
      continue;
    }
    const names = documents(directory)
      .map((file) => path.relative(directory, file))
      .sort((a, b) => Number.parseInt(a, 10) - Number.parseInt(b, 10));
    counts.add(names.length);
    if (!names.length) fail(directory, "规格目录不能为空");
    names.forEach((name, index) => {
      const file = path.join(directory, name);
      const match = /^(\d{2,})-([^/\\]+)\.mdx?$/.exec(name);
      if (!match || match[1] !== String(index).padStart(2, "0"))
        fail(file, "规格编号须从00连续且每编号唯一");
      const titles = markdown
        .parse(body(file))
        .children.filter((node) => node.type === "heading" && node.depth === 1);
      if (
        !match ||
        titles.length !== 1 ||
        text(titles[0]) !== match[1] + " " + match[2]
      )
        fail(file, "规格H1须唯一且与编号名称一致");
    });
  }
  if (counts.size > 1) fail(root, "四目录须使用同编号文件");
}

function documents(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name.startsWith(".")) return [];
    const file = path.join(directory, entry.name);
    return entry.isDirectory()
      ? documents(file)
      : entry.isFile() && /\.mdx?$/.test(entry.name)
        ? [file]
        : [];
  });
}

export function checkDocuments(root = contentRoot, sourceRepoRoot = repoRoot) {
  const isWorkspace = root === contentRoot;
  root = fs.realpathSync(root);
  sourceRepoRoot = fs.realpathSync(sourceRepoRoot);
  const files = documents(root);
  const errors = [];
  const headings = new Map();
  const fail = (file, message) =>
    errors.push(
      `${path.relative(root, file).split(path.sep).join("/")}：${message}`,
    );

  if (isWorkspace) {
    if (!fs.existsSync(path.join(root, "index.mdx")))
      fail(root, "缺少领域索引");
  }
  checkSpecificationSet(root, fail);
  for (const dir of fs.readdirSync(root, { withFileTypes: true })) {
    if (dir.isDirectory() && /^\d{2}-/.test(dir.name))
      checkSpecificationSet(path.join(root, dir.name), fail);
  }

  for (const origin of files) {
    visit(markdown.parse(body(origin)), (node) => {
      if (!["link", "image", "definition"].includes(node.type)) return;
      if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(node.url)) return;
      let target, anchor;
      try {
        target = decodeURIComponent(/^[^?#]*/.exec(node.url)[0]);
        const hash = node.url.indexOf("#");
        anchor = hash < 0 ? "" : decodeURIComponent(node.url.slice(hash + 1));
      } catch {
        fail(origin, `链接编码无效：${node.url}`);
        return;
      }
      const file =
        isWorkspace && target.startsWith("/")
          ? path.resolve(root, "../public", "." + target)
          : target
            ? path.resolve(path.dirname(origin), target)
            : origin;
      if (!inside(sourceRepoRoot, file)) {
        fail(origin, `链接超出仓库：${node.url}`);
        return;
      }
      if (!fs.existsSync(file)) {
        fail(origin, `本地链接不存在：${node.url}`);
        return;
      }
      if (!inside(sourceRepoRoot, fs.realpathSync(file))) {
        fail(origin, `链接超出仓库：${node.url}`);
        return;
      }
      if (!anchor || !/\.mdx?$/.test(file)) return;
      if (!headings.has(file)) {
        const slugger = new GithubSlugger();
        const ids = new Set();
        visit(markdown.parse(body(file)), "heading", (heading) =>
          ids.add(slugger.slug(text(heading))),
        );
        headings.set(file, ids);
      }
      if (!headings.get(file).has(anchor))
        fail(origin, `本地锚点不存在：${node.url}`);
    });
  }
  return { errors, count: files.length };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    const { errors, count } = checkDocuments();
    if (errors.length) {
      console.error(errors.join("\n"));
      process.exitCode = 1;
    } else
      console.log(
        `文档检查通过：${count} 份 Markdown，领域索引、本地链接与锚点有效。`,
      );
  } catch (error) {
    console.error(`文档检查失败：${error.message}`);
    process.exitCode = 1;
  }
}
