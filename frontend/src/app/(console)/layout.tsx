import { InstanceLayout } from "@/layout/instance";
import { requireOwner } from "@/lib/access";
export default async function Console({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireOwner();
  return <InstanceLayout user={user}>{children}</InstanceLayout>;
}
