import "server-only";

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
  return `<script>(function(c){try{var p=location.pathname;if(c.p&&p.indexOf(c.p)===0)p=p.slice(c.p.length);p=(p||"/")+(location.hash||"");
navigator.sendBeacon&&navigator.sendBeacon(c.o+"/api/t",JSON.stringify({s:c.s,p:p}));}catch(e){}
function lead(f){var a=f.getAttribute("action")||"";return f.hasAttribute("data-lead")||a===""||a.indexOf("mailto:")===0||a==="#";}
document.querySelectorAll("form").forEach(function(f){if(!lead(f))return;var h=document.createElement("input");h.type="text";h.name="company_website";h.tabIndex=-1;h.autocomplete="off";h.setAttribute("aria-hidden","true");h.style.cssText="position:absolute;left:-9999px;height:0;width:0;opacity:0";f.appendChild(h);});
document.addEventListener("submit",function(e){var f=e.target;if(!f||f.tagName!=="FORM"||!lead(f))return;e.preventDefault();var d=new FormData(f);d.append("_kind",f.getAttribute("data-lead")||"contact");d.append("_page",location.href.slice(0,300));
var b=f.querySelector("[type=submit],button");if(b){b.disabled=true;}
fetch(c.o+"/api/leads/"+c.s,{method:"POST",body:d}).then(function(r){return r.ok?r.json():Promise.reject(r)}).then(function(){var m=document.createElement("p");m.setAttribute("role","status");m.style.cssText="padding:1rem;border-radius:.75rem;background:rgba(16,185,129,.12);color:inherit;font-weight:600";m.textContent="Thank you! We got your message and will be in touch soon.";f.replaceWith(m);}).catch(function(){if(b)b.disabled=false;alert("Sorry, that didn't send. Please try again or contact us directly.");});},true);
})(${cfg});</script>`;
}

export function siteResponse(html: string | null, opts?: { request: Request; siteId: string; prefix?: string }) {
  if (!html) {
    return new Response("This site isn't published yet.", { status: 404, headers: { "Content-Type": "text/plain" } });
  }
  let body = html;
  if (opts) {
    const snippet = webSnippet(appOrigin(opts.request), opts.siteId, opts.prefix ?? "");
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
