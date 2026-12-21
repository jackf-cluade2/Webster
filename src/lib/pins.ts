// Pinned comments: the owner clicks a spot on their site preview and leaves a note there.
// The preview reports what is at that spot, and the note plus that description go to the AI agent.

export type Pin = {
  page: string; // site path, like "/" or "/menu"
  comment: string;
  tag: string; // element at the spot, like "h2" or "img"
  text: string; // the element's own words (or alt text)
  section: string; // heading of the section the spot is in
  y: number; // how far down the page, 0 to 100
  x: number; // how far across, 0 to 100
};

export const MAX_PINS = 10;

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const pct = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.min(100, Math.max(0, Math.round(v))) : 0);

/** Reads the pins a form sent. Anything malformed is dropped; a pin needs a comment. */
export function parsePins(raw: unknown): Pin[] {
  if (typeof raw !== "string" || !raw) return [];
  let list: unknown;
  try {
    list = JSON.parse(raw.slice(0, 20000));
  } catch {
    return [];
  }
  if (!Array.isArray(list)) return [];
  return list
    .map((p) => {
      const o = (p ?? {}) as Record<string, unknown>;
      const page = clean(o.page, 100);
      return {
        page: page.startsWith("/") ? page : "/",
        comment: clean(o.comment, 500),
        tag: clean(o.tag, 20).toLowerCase().replace(/[^a-z0-9]/g, ""),
        text: clean(o.text, 120),
        section: clean(o.section, 80),
        y: pct(o.y),
        x: pct(o.x),
      };
    })
    .filter((p) => p.comment)
    .slice(0, MAX_PINS);
}

const TAG_NAMES: Record<string, string> = {
  h1: "main heading", h2: "heading", h3: "heading", h4: "heading", p: "text", a: "link", button: "button",
  img: "image", li: "list item", nav: "navigation bar", header: "top of the page", footer: "footer",
  form: "form", input: "form field", textarea: "form field", section: "section", span: "text", div: "area",
};

/** Plain wording for the agent, one line per pin. */
export function pinsToNotes(pins: Pin[], pageName: (path: string) => string): string {
  if (!pins.length) return "";
  const lines = pins.map((p, i) => {
    const what = TAG_NAMES[p.tag] ?? "spot";
    const where = [
      `on the ${pageName(p.page)} page`,
      `at the ${what}${p.text ? ` "${p.text}"` : ""}`,
      p.section && p.section !== p.text ? `in the "${p.section}" section` : "",
      `about ${p.y}% of the way down the page and ${p.x < 34 ? "on the left" : p.x > 66 ? "on the right" : "in the middle"}`,
    ].filter(Boolean).join(", ");
    return `${i + 1}. ${where}: ${p.comment}`;
  });
  return `The owner pinned comments on exact spots of the site. Apply each one to that spot:\n${lines.join("\n")}`;
}

/** Short summary for the site's history list. */
export function pinsSummary(pins: Pin[]) {
  return pins.map((p) => `Pinned: ${p.comment.slice(0, 80)}`);
}

/**
 * Script added to the dashboard's preview (never to the live site). In comment mode, a click picks a spot
 * and the preview tells the dashboard what is there; the dashboard sends back the pins to draw.
 * The preview is sandboxed without same-origin access, so messages are the only link between the two.
 */
export const PIN_SCRIPT = `<script data-webster-pins>
(function(){
  var on=false, layer=null;
  function words(el){return ((el.getAttribute&&el.getAttribute('alt'))||el.innerText||el.textContent||'').replace(/\\s+/g,' ').trim().slice(0,120);}
  function sectionOf(el){
    for(var n=el;n&&n!==document.body;n=n.parentElement){
      if(/^(SECTION|HEADER|FOOTER|NAV|MAIN|ARTICLE|ASIDE)$/.test(n.tagName)){
        var h=n.querySelector('h1,h2,h3');
        return h?words(h):(n.id||n.tagName.toLowerCase());
      }
    }
    return '';
  }
  function draw(list){
    if(!layer){layer=document.createElement('div');layer.style.cssText='position:absolute;left:0;top:0;width:0;height:0;z-index:2147483647';document.body.appendChild(layer);}
    layer.innerHTML='';
    var h=document.documentElement.scrollHeight;
    (list||[]).forEach(function(p,i){
      var d=document.createElement('div');
      d.textContent=String(i+1);
      d.style.cssText='position:absolute;width:26px;height:26px;margin:-28px 0 0 -2px;border-radius:50% 50% 50% 0;background:#10B981;color:#04130d;font:700 13px/26px system-ui,sans-serif;text-align:center;box-shadow:0 2px 8px rgba(0,0,0,.35);border:2px solid #fff;pointer-events:none';
      d.style.left=(p.x/100*document.documentElement.clientWidth)+'px';
      d.style.top=(p.y/100*h)+'px';
      layer.appendChild(d);
    });
  }
  window.addEventListener('message',function(e){
    if(e.source!==window.parent||!e.data||e.data.webster!=='pins')return;
    on=!!e.data.on;
    document.documentElement.style.cursor=on?'crosshair':'';
    draw(e.data.list);
  });
  document.addEventListener('click',function(e){
    if(!on)return;
    e.preventDefault();e.stopPropagation();
    var el=e.target, doc=document.documentElement, best=null, area=Infinity;
    // A decoration layered on top (like a header's background glow) can catch the click: use the smallest
    // element under the pointer inside it instead, so the pin names the heading or button the owner means.
    if(el.querySelectorAll){var all=el.querySelectorAll('*');for(var i=0;i<all.length&&i<2000;i++){var r=all[i].getBoundingClientRect();
      if(r.width&&r.height&&e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom&&r.width*r.height<area){best=all[i];area=r.width*r.height;}}}
    if(best)el=best;
    parent.postMessage({webster:'pin',tag:el.tagName.toLowerCase(),text:words(el),section:sectionOf(el),
      x:e.clientX/doc.clientWidth*100,y:e.pageY/doc.scrollHeight*100},'*');
  },true);
  parent.postMessage({webster:'pins-ready'},'*');
})();
</script>`;

/** Adds the pin script to a preview page, just before </body>. */
export function withPinScript(html: string) {
  const at = html.lastIndexOf("</body>");
  return at === -1 ? html + PIN_SCRIPT : html.slice(0, at) + PIN_SCRIPT + html.slice(at);
}
