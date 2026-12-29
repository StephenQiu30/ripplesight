import { redirect, notFound } from "next/navigation";
import { identity, initialized, localRequest } from "@/lib/access";
import { AccessForm } from "@/components/ui/access-form";
export const metadata = { title: "登录 · Ripplesight" };
export default async function Login() {
  if (!(await localRequest())) notFound();
  if (await identity()) redirect("/workspace");
  return <AccessForm setup={!(await initialized())} />;
}
