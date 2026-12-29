"use server";
import { redirect } from "next/navigation";
import { openSession, closeSession } from "@/lib/access";
export async function signIn(_: string, form: FormData) {
  let error;
  try {
    error = await openSession(form);
  } catch {
    return "无法读取本机账户，请检查用户目录的访问权限。";
  }
  if (error) return error;
  redirect("/workspace");
}
export async function signOut() {
  await closeSession();
}
