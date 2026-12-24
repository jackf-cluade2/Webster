import Link from "next/link";

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2 font-semibold tracking-tight text-white">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/webster-mark.svg" alt="" width={32} height={32} className="rounded-lg" />
      <span className="rail-text text-lg">Webster</span>
    </Link>
  );
}
