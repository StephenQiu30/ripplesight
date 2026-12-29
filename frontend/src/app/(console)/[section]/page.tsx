import { notFound } from "next/navigation";
import { requireOwner } from "@/lib/access";
import { isSection, pages } from "@/lib/pages";
import { BusinessPage } from "@/components/ui/business-page";
import { Diagnostics } from "@/app/diagnostics";
type Props = { params: Promise<{ section: string }> };
export async function generateMetadata({ params }: Props) {
  const { section } = await params;
  return {
    title: isSection(section)
      ? pages[section] + " · Ripplesight"
      : "Ripplesight",
  };
}
export default async function Page({ params }: Props) {
  const { section } = await params;
  if (!isSection(section)) notFound();
  const user = await requireOwner();
  return section === "health" ? (
    <Diagnostics />
  ) : (
    <BusinessPage key={section} section={section} name={user.name} />
  );
}
