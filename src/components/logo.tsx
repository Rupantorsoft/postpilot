import Image from "next/image";
import Link from "next/link";
import { withBase } from "@/lib/base-path";

export function Logo({ href = "/dashboard", showProduct = true, compact = false }: { href?: string; showProduct?: boolean; compact?: boolean }) {
  return (
    <Link href={href} className="flex items-center gap-3" aria-label="Post Pilot by Rupantorsoft — হোম">
      <Image src={withBase("/brand/logo-96.webp")} alt="" width={40} height={40} className={compact ? "h-9 w-9" : "h-10 w-10"} priority />
      <span className={`flex-col leading-tight ${compact ? "hidden sm:flex" : "flex"}`}>
        <span className="font-display text-lg font-bold tracking-tight text-fg">
          Rupantor<span className="text-accent">soft</span>
        </span>
        {showProduct && <span className="font-display text-xs font-medium tracking-wide text-fg-3">Post Pilot</span>}
      </span>
    </Link>
  );
}
