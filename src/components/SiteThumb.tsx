"use client";
import { useEffect, useRef, useState } from "react";

const WIDTH = 1280;

/** A small live picture of a site's home page. It can't be clicked, scrolled or focused: the card around it is the link. */
export function SiteThumb({ html, name }: { html: string; name: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  const [near, setNear] = useState(false); // drawn only once it's about to be seen
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const size = new ResizeObserver(([e]) => setScale(e.contentRect.width / WIDTH));
    size.observe(el);
    const seen = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: "300px" });
    seen.observe(el);
    return () => {
      size.disconnect();
      seen.disconnect();
    };
  }, []);
  return (
    <div ref={ref} inert aria-hidden="true" className="pointer-events-none relative aspect-[16/10] overflow-hidden border-b border-white/10 bg-obsidian">
      {html ? (
        near && scale > 0 && (
          <iframe title={`${name} preview`} srcDoc={html} sandbox="allow-scripts" tabIndex={-1} className="absolute left-0 top-0 origin-top-left border-0 bg-white" style={{ width: WIDTH, height: WIDTH * 0.625, transform: `scale(${scale})` }} />
        )
      ) : (
        <div className="grid h-full place-items-center text-sm text-slate-400">Not built yet</div>
      )}
    </div>
  );
}
