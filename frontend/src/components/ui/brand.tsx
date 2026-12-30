import Link from "next/link";
import { Orbit } from "lucide-react";

export function Brand() {
  return (
    <Link
      href="/"
      className="inline-flex items-center gap-2 font-semibold tracking-tight"
    >
      <Orbit aria-hidden className="text-ring" />
      Ripplesight
    </Link>
  );
}
