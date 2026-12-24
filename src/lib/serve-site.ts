import "server-only";
import { pageAt, pagePaths, prefixPageLinks } from "@/lib/pages";
import { applySeo, type Seo } from "@/lib/seo";

// Customer sites are AI-written HTML served from Webster's own servers. The CSP
// sandbox gives each page an opaque origin, so its scripts can't read Webster's
// cookies or call the dashboard as the signed-in user.

/** Webster's own address, where published sites send visits and form submissions. */
function appOrigin(request: Request) {
  return (process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin).replace(/\/$/, "");
}

/**
 * A tiny script added to every published site: it counts the visit, and sends forms with data-lead
 * (or forms that would otherwise go nowhere) to the owner's leads inbox, then thanks the visitor.
 */
function webSnippet(origin: string, siteId: string, prefix: string) {
  const cfg = JSON.stringify({ o: origin, s: siteId, p: prefix });
  // Details the owner hasn't filled in yet ("[Your phone number]") stay hidden from visitors. If the text
  // was filled in but the marker was left behind, the element is shown again.
  return `<style>[data-webster-todo]{display:none!important}</style><script>document.querySelectorAll("[data-webster-todo]").forEach(function(e){if(!/\\[[A-Za-z][^\\[\\]]{2,120}\\]/.test(e.outerHTML))e.removeAttribute("data-webster-todo");});</script><script>(function(c){try{var p=location.pathname;if(c.p&&p.indexOf(c.p)===0)p=p.slice(c.p.length);p=(p||"/")+(location.hash||"");
navigator.sendBeacon&&navigator.sendBeacon(c.o+"/api/t",JSON.stringify({s:c.s,p:p}));}catch(e){}
function lead(f){if(f.closest&&f.closest(".wbs"))return false;var a=f.getAttribute("action")||"";return f.hasAttribute("data-lead")||a===""||a.indexOf("mailto:")===0||a==="#";}
document.querySelectorAll("form").forEach(function(f){if(!lead(f))return;var h=document.createElement("input");h.type="text";h.name="company_website";h.tabIndex=-1;h.autocomplete="off";h.setAttribute("aria-hidden","true");h.style.cssText="position:absolute;left:-9999px;height:0;width:0;opacity:0";f.appendChild(h);});
document.addEventListener("submit",function(e){var f=e.target;if(!f||f.tagName!=="FORM"||!lead(f))return;e.preventDefault();var d=new FormData(f);d.append("_kind",f.getAttribute("data-lead")||"contact");d.append("_page",location.href.slice(0,300));
var b=f.querySelector("[type=submit],button");if(b){b.disabled=true;}
fetch(c.o+"/api/leads/"+c.s,{method:"POST",body:d}).then(function(r){return r.ok?r.json():Promise.reject(r)}).then(function(){var m=document.createElement("p");m.setAttribute("role","status");m.style.cssText="padding:1rem;border-radius:.75rem;background:rgba(16,185,129,.12);color:inherit;font-weight:600";m.textContent="Thank you! We got your message and will be in touch soon.";f.replaceWith(m);}).catch(function(){if(b)b.disabled=false;alert("Sorry, that didn't send. Please try again or contact us directly.");});},true);
})(${cfg});</script>`;
}

/**
 * Serves one page of a published site. `bundle` is everything stored in sites.html (all pages);
 * `path` is the page asked for ("/" or "/about").
 */
/**
 * Webster's live store and booking widgets. The agent leaves <div data-webster-store> and <div data-webster-booking>
 * where they belong; this fills them from Webster's API, styled with the site's --webster-accent color.
 * Everything visitor-facing is set with textContent, never innerHTML.
 */
function widgetSnippet(origin: string, siteId: string) {
  const cfg = JSON.stringify({ o: origin, s: siteId });
  return `<style>
.wbs{font:inherit;color:inherit;--wa:var(--webster-accent,#10B981)}
.wbs *{box-sizing:border-box}
.wbs-grid{display:grid;gap:1.25rem;grid-template-columns:repeat(auto-fill,minmax(220px,1fr))}
.wbs-card{display:flex;flex-direction:column;border:1px solid rgba(127,127,127,.25);border-radius:16px;overflow:hidden;background:rgba(127,127,127,.04)}
.wbs-card img{width:100%;aspect-ratio:4/3;object-fit:cover;display:block}
.wbs-body{display:flex;flex:1;flex-direction:column;gap:.4rem;padding:1rem}
.wbs-name{font-weight:700;font-size:1.05rem;margin:0}
.wbs-desc{opacity:.75;font-size:.92rem;margin:0;flex:1}
.wbs-price{font-weight:700;font-size:1.1rem}
.wbs-btn{appearance:none;border:0;cursor:pointer;border-radius:999px;padding:.7rem 1.2rem;font:inherit;font-weight:700;background:var(--wa);color:#fff;transition:filter .15s,transform .15s}
.wbs-btn:hover{filter:brightness(1.08);transform:translateY(-1px)}
.wbs-btn:disabled{opacity:.6;cursor:wait;transform:none}
.wbs-ghost{background:transparent;color:inherit;border:1px solid rgba(127,127,127,.35)}
.wbs-on{background:var(--wa);color:#fff;border-color:var(--wa)}
.wbs-row{display:flex;flex-wrap:wrap;gap:.5rem}
.wbs-box{border:1px solid rgba(127,127,127,.25);border-radius:16px;padding:1.25rem;background:rgba(127,127,127,.04);max-width:640px}
.wbs-box h3{margin:0 0 .75rem;font-size:1.1rem}
.wbs-step{margin-top:1rem}
.wbs-label{display:block;font-weight:600;font-size:.9rem;margin:.75rem 0 .35rem}.wbs [hidden]{display:none}
.wbs input,.wbs textarea{width:100%;font:inherit;color:inherit;background:transparent;border:1px solid rgba(127,127,127,.35);border-radius:10px;padding:.65rem .8rem}
.wbs input:focus,.wbs textarea:focus,.wbs-btn:focus-visible{outline:2px solid var(--wa);outline-offset:2px}
.wbs-msg{padding:1rem;border-radius:12px;background:color-mix(in srgb,var(--wa) 14%,transparent);font-weight:600;margin:0}
.wbs-err{color:#dc2626;font-size:.9rem;margin:.5rem 0 0}
.wbs-muted{opacity:.7;font-size:.9rem}
.wbs-banner{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483647;max-width:92vw;padding:1rem 1.4rem;border-radius:14px;background:#0f172a;color:#fff;box-shadow:0 10px 30px rgba(0,0,0,.25);font:600 15px/1.4 system-ui,sans-serif}
</style><script>(function(c){
function el(t,cl,tx){var e=document.createElement(t);if(cl)e.className=cl;if(tx!=null)e.textContent=tx;return e;}
function money(n,cur){try{return new Intl.NumberFormat(undefined,{style:"currency",currency:cur.toUpperCase()}).format(n/100);}catch(e){return (n/100).toFixed(2)+" "+cur.toUpperCase();}}
if(/[?&]order=thanks/.test(location.search)){var b=el("div","wbs-banner","Thank you! Your order is paid. You'll get a confirmation email shortly.");b.setAttribute("role","status");document.body.appendChild(b);setTimeout(function(){b.remove();},9000);}
document.querySelectorAll("[data-webster-store]").forEach(function(box){box.classList.add("wbs");
fetch(c.o+"/api/store/"+c.s).then(function(r){return r.json();}).then(function(d){var ps=d.products||[];
if(!ps.length){box.appendChild(el("p","wbs-muted","New products are coming soon."));return;}
var how=d.delivery&&!d.pickup?"delivery":"pickup";if(d.pickup&&d.delivery){var hw=el("div","wbs-row");hw.setAttribute("role","radiogroup");hw.setAttribute("aria-label","Pickup or delivery");hw.style.marginBottom="1rem";
[["pickup","Pickup"+(d.pickupNote?" · "+d.pickupNote:"")],["delivery","Delivery"+(d.deliveryFee?" (+"+money(d.deliveryFee,ps[0].currency)+")":" (free)")+(d.deliveryNote?" · "+d.deliveryNote:"")]].forEach(function(o){var b=el("button","wbs-btn wbs-ghost",o[1]);b.type="button";b.setAttribute("role","radio");var on=function(){hw.querySelectorAll("button").forEach(function(x){x.classList.toggle("wbs-on",x===b);x.setAttribute("aria-checked",String(x===b));});how=o[0];};if(o[0]===how)setTimeout(on);b.addEventListener("click",on);hw.appendChild(b);});box.appendChild(hw);}
var g=el("div","wbs-grid");ps.forEach(function(p){var card=el("article","wbs-card");
if(p.image){var im=el("img");im.src=p.image;im.alt=p.name;im.loading="lazy";card.appendChild(im);}
var body=el("div","wbs-body");body.appendChild(el("h3","wbs-name",p.name));if(p.description)body.appendChild(el("p","wbs-desc",p.description));
body.appendChild(el("div","wbs-price",money(p.price,p.currency)));var btn=el("button","wbs-btn","Buy now");btn.type="button";
var err=el("p","wbs-err");btn.addEventListener("click",function(){btn.disabled=true;btn.textContent="Opening checkout…";err.textContent="";var f=new FormData();f.append("product",p.id);f.append("quantity","1");f.append("fulfillment",how);f.append("_page",location.href.slice(0,300));
fetch(c.o+"/api/store/"+c.s,{method:"POST",body:f}).then(function(r){return r.json();}).then(function(j){if(j.url){location.href=j.url;}else{throw new Error(j.error||"");}}).catch(function(e){btn.disabled=false;btn.textContent="Buy now";err.textContent=e.message||"Checkout isn't available right now. Please try again.";});});
body.appendChild(btn);body.appendChild(err);card.appendChild(body);g.appendChild(card);});box.appendChild(g);}).catch(function(){});});
document.querySelectorAll("[data-webster-booking]").forEach(function(box){box.classList.add("wbs");
fetch(c.o+"/api/bookings/"+c.s).then(function(r){return r.json();}).then(function(d){var sv=d.services||[];if(!sv.length){box.appendChild(el("p","wbs-muted","Online booking opens soon. Please contact us to book."));return;}
var wrap=el("div","wbs-box");wrap.appendChild(el("h3",null,"Book online"));var chosen={s:sv.length===1?0:null,date:null,start:null};
var s1=el("div","wbs-step");s1.appendChild(el("span","wbs-label","1. Choose a service"));var r1=el("div","wbs-row");
sv.forEach(function(x){var b=el("button","wbs-btn wbs-ghost",(x.kind==="call"?"📞 ":"")+x.name+" · "+x.minutes+" min"+(x.price?" · "+x.price:""));b.type="button";b.dataset.i=x.id;if(chosen.s===x.id)b.classList.add("wbs-on");
b.addEventListener("click",function(){chosen.s=x.id;chosen.start=null;r1.querySelectorAll("button").forEach(function(o){o.classList.toggle("wbs-on",o===b);});load();});r1.appendChild(b);});
s1.appendChild(r1);wrap.appendChild(s1);
var s2=el("div","wbs-step");var lab=el("label","wbs-label","2. Pick a day");var di=el("input");di.type="date";di.min=d.firstDate;di.max=d.lastDate;di.value=d.firstDate;lab.appendChild(di);s2.appendChild(lab);
var times=el("div","wbs-row");times.setAttribute("aria-live","polite");s2.appendChild(times);wrap.appendChild(s2);
var s3=el("form","wbs-step");s3.hidden=true;s3.appendChild(el("span","wbs-label","3. Your details"));
var ph={};[["name","Your name","text",true],["email","Email","email",true],["phone","Phone (optional)","tel",false]].forEach(function(f){var l=el("label","wbs-label",f[1]);var i=el("input");i.name=f[0];i.type=f[2];i.required=f[3];l.appendChild(i);s3.appendChild(l);ph={l:l,i:i};});
var pl=el("label","wbs-label","How many people?");var pi=el("input");pi.name="party";pi.type="number";pi.min="1";pi.max="100";pi.value="2";pl.appendChild(pi);s3.appendChild(pl);
function kind(){var x=sv.filter(function(o){return o.id===chosen.s;})[0];var k=x&&x.kind;pl.hidden=k!=="reservation";pi.required=k==="reservation";ph.i.required=k==="call";ph.l.firstChild.nodeValue=k==="call"?"Phone number we'll call":"Phone (optional)";}
var nl=el("label","wbs-label","Anything we should know? (optional)");var nt=el("textarea");nt.name="note";nt.rows=2;nl.appendChild(nt);s3.appendChild(nl);
var hp=el("input");hp.name="company_website";hp.tabIndex=-1;hp.autocomplete="off";hp.setAttribute("aria-hidden","true");hp.style.cssText="position:absolute;left:-9999px;height:0;width:0;opacity:0";s3.appendChild(hp);
var go=el("button","wbs-btn","Confirm booking");go.type="submit";go.style.marginTop="1rem";s3.appendChild(go);var er=el("p","wbs-err");er.setAttribute("role","alert");s3.appendChild(er);wrap.appendChild(s3);
wrap.appendChild(el("p","wbs-muted","Times are in "+String(d.timezone).replace(/_/g," ")+" time."));
function load(){kind();times.textContent="";s3.hidden=true;if(chosen.s===null){times.appendChild(el("p","wbs-muted","Choose a service first."));return;}chosen.date=di.value;times.appendChild(el("p","wbs-muted","Loading free times…"));
fetch(c.o+"/api/bookings/"+c.s+"?service="+chosen.s+"&date="+encodeURIComponent(chosen.date)).then(function(r){return r.json();}).then(function(j){times.textContent="";var sl=j.slots||[];if(!sl.length){times.appendChild(el("p","wbs-muted","No free times that day. Try another day."));return;}
sl.forEach(function(t){var b=el("button","wbs-btn wbs-ghost",t.label);b.type="button";b.addEventListener("click",function(){chosen.start=t.start;times.querySelectorAll("button").forEach(function(o){o.classList.toggle("wbs-on",o===b);});s3.hidden=false;});times.appendChild(b);});}).catch(function(){times.textContent="";times.appendChild(el("p","wbs-err","Couldn't load times. Please try again."));});}
di.addEventListener("change",load);
s3.addEventListener("submit",function(e){e.preventDefault();if(!chosen.start)return;go.disabled=true;er.textContent="";var f=new FormData(s3);f.append("service",String(chosen.s));f.append("start",chosen.start);
fetch(c.o+"/api/bookings/"+c.s,{method:"POST",body:f}).then(function(r){return r.json().then(function(j){return{ok:r.ok,j:j};});}).then(function(x){if(!x.ok)throw new Error(x.j.error||"");wrap.textContent="";var m=el("p","wbs-msg","You're booked for "+x.j.when+". We've emailed you a confirmation.");m.setAttribute("role","status");wrap.appendChild(m);})
.catch(function(e2){go.disabled=false;er.textContent=e2.message||"That didn't go through. Please try again.";load();});});
box.appendChild(wrap);load();}).catch(function(){});});
})(${cfg});</script>`;
}

export function servePage(bundle: string | null, opts: { request: Request; siteId: string; prefix?: string; path?: string; name?: string; url?: string; seo?: Seo; logo?: string }) {
  if (!bundle) return siteResponse(null);
  const path = opts.path ?? "/";
  const html = pageAt(bundle, path);
  if (html === null) {
    return new Response("Page not found.", { status: 404, headers: { "Content-Type": "text/plain" } });
  }
  const clean = path.replace(/\/+$/, "") || "/";
  const tagged = opts.url ? applySeo(html, { seo: opts.seo ?? {}, path: clean, name: opts.name ?? "", url: opts.url + (clean === "/" ? "" : clean), logo: opts.logo }) : html;
  const linked = opts.prefix ? prefixPageLinks(tagged, opts.prefix, pagePaths(bundle)) : tagged;
  return siteResponse(linked, opts);
}

export function siteResponse(html: string | null, opts?: { request: Request; siteId: string; prefix?: string }) {
  if (!html) {
    return new Response("This site isn't published yet.", { status: 404, headers: { "Content-Type": "text/plain" } });
  }
  let body = html;
  if (opts) {
    const origin = appOrigin(opts.request);
    const widgets = /data-webster-(store|booking)|[?&]order=thanks/.test(body) || /[?&]order=thanks/.test(new URL(opts.request.url).search);
    const snippet = webSnippet(origin, opts.siteId, opts.prefix ?? "") + (widgets ? widgetSnippet(origin, opts.siteId) : "");
    const at = body.toLowerCase().lastIndexOf("</body>");
    body = at === -1 ? body + snippet : body.slice(0, at) + snippet + body.slice(at);
  }
  return new Response(body, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": "sandbox allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals",
      "Cache-Control": "public, s-maxage=60, stale-while-revalidate=600",
    },
  });
}
