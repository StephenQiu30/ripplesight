import { redirect } from "next/navigation";
import { identity } from "@/lib/access";
export default async function Home() {
  redirect((await identity()) ? "/workspace" : "/login");
}
