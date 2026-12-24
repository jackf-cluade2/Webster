import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { fillLegalDetails, missingLegalDetails } from "@/lib/legal-details";

// Renders one of the legal policies from src/content/legal.ts: headings, paragraphs, lists, tables, **bold** and [links](/page).
// Built from plain React elements, so nothing in the text can run as code. [Bracketed] placeholders are highlighted.

function inline(text: string, key = 0): React.ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\(\/[^)]*\)|\[[^\]]+\])/g).map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={`${key}-${i}`} className="font-semibold text-white">{inline(part.slice(2, -2), i)}</strong>;
    const link = part.match(/^\[([^\]]+)\]\((\/[^)]*)\)$/);
    if (link) return <Link key={`${key}-${i}`} href={link[2]} className="text-emerald hover:underline">{link[1]}</Link>;
    if (part.startsWith("[") && part.endsWith("]")) return <mark key={`${key}-${i}`} className="rounded bg-amber-400/15 px-1 text-amber-200">{part}</mark>;
    return part;
  });
}

const slug = (s: string) => s.toLowerCase().replace(/^\d+\.\s*/, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function render(md: string) {
  const out: React.ReactNode[] = [];
  const lines = md.split("\n");
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    const h = line.match(/^(#{2,3})\s+(.*)/);
    if (h) {
      const Tag = h[1] === "##" ? "h2" : "h3";
      out.push(<Tag key={i} id={slug(h[2])} className={Tag === "h2" ? "mt-12 scroll-mt-24 text-2xl font-semibold text-white" : "mt-6 text-lg font-semibold text-white"}>{inline(h[2])}</Tag>);
      i++;
      continue;
    }
    if (line.startsWith("|")) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i].startsWith("|")) {
        if (!/^\|\s*-/.test(lines[i])) rows.push(lines[i].slice(1, -1).split("|").map((c) => c.trim()));
        i++;
      }
      const [head, ...body] = rows;
      out.push(
        <div key={i} className="mt-4 overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full text-left text-sm">
            <thead className="bg-charcoal/60 text-slate-200"><tr>{head.map((c, j) => <th key={j} className="px-4 py-2 font-semibold">{inline(c)}</th>)}</tr></thead>
            <tbody className="text-slate-300">{body.map((r, k) => <tr key={k} className="border-t border-white/5">{r.map((c, j) => <td key={j} className="px-4 py-2 align-top">{inline(c)}</td>)}</tr>)}</tbody>
          </table>
        </div>,
      );
      continue;
    }
    const isItem = (l: string) => /^(\s*)(-|\d+\.)\s+/.test(l);
    if (isItem(line)) {
      const ordered = /^\d+\./.test(line);
      const items: { text: string; sub: string[] }[] = [];
      while (i < lines.length && isItem(lines[i])) {
        const l = lines[i];
        if (/^\s+-\s+/.test(l) && items.length) items[items.length - 1].sub.push(l.replace(/^\s+-\s+/, ""));
        else items.push({ text: l.replace(/^(-|\d+\.)\s+/, ""), sub: [] });
        i++;
      }
      const Tag = ordered ? "ol" : "ul";
      out.push(
        <Tag key={i} className={`mt-4 space-y-2 pl-5 text-slate-300 ${ordered ? "list-decimal" : "list-disc"}`}>
          {items.map((it, k) => (
            <li key={k}>
              {inline(it.text)}
              {it.sub.length > 0 && <ul className="mt-2 list-[circle] space-y-1 pl-5">{it.sub.map((s, j) => <li key={j}>{inline(s)}</li>)}</ul>}
            </li>
          ))}
        </Tag>,
      );
      continue;
    }
    out.push(<p key={i} className="mt-4 leading-relaxed text-slate-300">{inline(line)}</p>);
    i++;
  }
  return out;
}

export function LegalDoc({ title, text: draft }: { title: string; text: string }) {
  const text = fillLegalDetails(draft);
  const sections = [...text.matchAll(/^## (.*)$/gm)].map((m) => m[1]);
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl px-6 py-16">
        <h1 className="text-4xl font-bold text-white">{title}</h1>
        {missingLegalDetails().length > 0 && (
          <p className="mt-4 rounded-lg border border-amber-400/20 bg-amber-400/5 p-3 text-sm text-amber-200" data-legal-draft>
            Not final yet. Highlighted text in [brackets] is filled in before Webster opens to the public.
          </p>
        )}
        <nav aria-label="On this page" className="mt-8 rounded-2xl border border-white/10 bg-charcoal/40 p-5">
          <p className="text-sm font-semibold text-white">On this page</p>
          <ol className="mt-2 gap-6 space-y-1 text-sm sm:columns-2">
            {sections.map((s) => <li key={s}><a href={`#${slug(s)}`} className="text-slate-400 hover:text-emerald">{s}</a></li>)}
          </ol>
        </nav>
        <article className="mt-4">{render(text)}</article>
      </main>
      <SiteFooter />
    </>
  );
}
