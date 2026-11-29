import Image from "next/image";
import Link from "next/link";

export function Logo({ href = "/dashboard", showProduct = true }: { href?: string; showProduct?: boolean }) {
  return (
    <Link href={href} className="flex items-center gap-3" aria-label="Post Pilot by Rupantorsoft — হোম">
      <Image src="/brand/logo-96.webp" alt="" width={40} height={40} className="h-10 w-10" priority />
      <span className="flex flex-col leading-tight">
        <span className="font-display text-lg font-bold tracking-tight text-white">
          Rupantor<span className="text-brand-400">soft</span>
        </span>
        {showProduct && <span className="font-display text-xs font-medium tracking-wide text-slate-400">Post Pilot</span>}
      </span>
    </Link>
  );
}
