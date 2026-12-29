import "server-only";
import { randomBytes, scrypt, timingSafeEqual, createHash } from "node:crypto";
import { homedir } from "node:os";
import { join } from "node:path";
import { mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

const directory =
  process.env.RIPPLESIGHT_WEB_HOME || join(homedir(), ".ripplesight", "web");
const owner = join(directory, "owner.json");
const cookie = "ripplesight_local";
const ttl = 8 * 3600;
const failures: number[] = [];
export async function localRequest() {
  const host = (await headers()).get("host") ?? "";
  return /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host);
}
async function read(path: string) {
  try {
    return await readFile(path, "utf8");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}
export async function initialized() {
  return (await read(owner)) !== null;
}
function sessionPath(token: string) {
  return join(
    directory,
    "session-" + createHash("sha256").update(token).digest("hex"),
  );
}
function digest(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(
      password,
      salt,
      64,
      { N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024 },
      (e, key) => (e ? reject(e) : resolve(key)),
    ),
  );
}
export async function identity() {
  if (!(await localRequest())) return null;
  const token = (await cookies()).get(cookie)?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const path = sessionPath(token);
  const value = await read(path);
  if (!value) return null;
  const { expires, salt } = JSON.parse(value);
  if (!(expires > Date.now())) {
    await rm(path, { force: true });
    return null;
  }
  const raw = await read(owner);
  if (!raw) return null;
  const account = JSON.parse(raw);
  return account.salt === salt
    ? { name: String(account.name), expires: Number(expires) }
    : null;
}
export async function requireOwner() {
  const user = await identity();
  if (!user) redirect("/login");
  return user;
}
export async function openSession(form: FormData) {
  if (!(await localRequest())) return "请从本机访问。";
  const name = String(form.get("name") ?? "").trim();
  const password = String(form.get("password") ?? "");
  if (
    !name ||
    name.length > 48 ||
    password.length < 12 ||
    password.length > 128
  )
    return "请填写用户名和 12 至 128 位密码。";
  const raw = await read(owner);
  const setup = form.get("setup") === "yes";
  if (setup !== (raw === null)) return "账户状态已更新，请刷新页面。";
  if (setup && password !== form.get("confirm"))
    return "两次输入的密码不一致。";
  while (failures.length && failures[0] < Date.now() - 60000) failures.shift();
  if (failures.length >= 5) return "尝试次数过多，请一分钟后重试。";
  failures.push(Date.now());
  const account = raw ? JSON.parse(raw) : null;
  const salt = account?.salt ?? randomBytes(24).toString("hex");
  const hash = await digest(password, salt);
  if (account) {
    if (
      !timingSafeEqual(hash, Buffer.from(account.hash, "hex")) ||
      account.name !== name
    )
      return "用户名或密码错误。";
  } else {
    await mkdir(directory, { recursive: true, mode: 0o700 });
    try {
      await writeFile(
        owner,
        JSON.stringify({ name, salt, hash: hash.toString("hex") }),
        { flag: "wx", mode: 0o600 },
      );
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "EEXIST")
        return "管理员已创建，请刷新后登录。";
      throw e;
    }
  }
  failures.length = 0;
  await closeSession();
  const token = randomBytes(32).toString("hex");
  await writeFile(
    sessionPath(token),
    JSON.stringify({ salt, expires: Date.now() + ttl * 1000 }),
    { flag: "wx", mode: 0o600 },
  );
  (await cookies()).set(cookie, token, {
    httpOnly: true,
    sameSite: "strict",
    path: "/",
    maxAge: ttl,
    secure: (await headers()).get("x-forwarded-proto") === "https",
  });
  return null;
}
export async function closeSession() {
  const jar = await cookies();
  const token = jar.get(cookie)?.value;
  if (token) await rm(sessionPath(token), { force: true });
  jar.delete(cookie);
}
