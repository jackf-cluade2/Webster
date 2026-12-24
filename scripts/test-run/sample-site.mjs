// A realistic sample of what the agent produces, used by the test stand-in so screenshots
// show a real-looking Webster site. The real agent writes a fresh design for every business.
export function sampleSite(name, { refresh = false, version = 1 } = {}) {
  const accent = refresh ? "#e07a3f" : "#10b981";
  const headline = refresh ? `Fresh for this season at ${name}` : `Made fresh every morning at ${name}`;
  const sub = refresh
    ? "Our new seasonal menu is here. Come taste what's new, or order ahead for pickup."
    : "Small batches, real ingredients and a warm welcome. Stop by, or order ahead for pickup.";
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${name}</title>
<style>
:root{--a:${accent};--ink:#1c1917;--muted:#57534e;--bg:#fffbf5}
*{box-sizing:border-box;margin:0}body{font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;color:var(--ink);background:var(--bg);line-height:1.6}
a{color:inherit}.wrap{max-width:1100px;margin:auto;padding:0 24px}
nav{position:sticky;top:0;z-index:5;background:rgba(255,251,245,.85);backdrop-filter:blur(10px);border-bottom:1px solid #0000000d}
nav .wrap{display:flex;align-items:center;justify-content:space-between;height:64px}
.logo{font-weight:800;font-size:20px;letter-spacing:-.02em}.logo span{color:var(--a)}
nav ul{display:flex;gap:28px;list-style:none;padding:0;font-size:15px;color:var(--muted)}
.btn{display:inline-block;background:var(--a);color:#fff;padding:12px 22px;border-radius:999px;font-weight:600;text-decoration:none;transition:transform .2s,box-shadow .2s}
.btn:hover{transform:translateY(-2px);box-shadow:0 10px 24px -8px var(--a)}.btn.ghost{background:transparent;color:var(--ink);border:1.5px solid #00000026}
header{position:relative;overflow:hidden;padding:110px 0 90px}
header:before{content:"";position:absolute;inset:-40% -10% auto auto;width:620px;height:620px;border-radius:50%;background:radial-gradient(circle,var(--a) 0%,transparent 65%);opacity:.18;animation:float 9s ease-in-out infinite}
@keyframes float{50%{transform:translate(-40px,30px) scale(1.08)}}
.tag{display:inline-block;font-size:13px;font-weight:600;color:var(--a);background:color-mix(in srgb,var(--a) 12%,white);padding:6px 14px;border-radius:999px}
h1{font-size:clamp(40px,6vw,68px);line-height:1.05;letter-spacing:-.03em;margin:18px 0;max-width:780px}
header p{font-size:19px;color:var(--muted);max-width:560px}.cta{display:flex;gap:12px;margin-top:32px;flex-wrap:wrap}
section{padding:90px 0}h2{font-size:clamp(28px,4vw,42px);letter-spacing:-.02em;margin-bottom:12px}.lead{color:var(--muted);max-width:560px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:20px;margin-top:40px}
.card{background:#fff;border:1px solid #0000000f;border-radius:20px;padding:28px;transition:transform .3s,box-shadow .3s}
.card:hover{transform:translateY(-6px);box-shadow:0 20px 40px -20px #0003}.card .icon{width:44px;height:44px;border-radius:12px;background:color-mix(in srgb,var(--a) 15%,white);display:grid;place-items:center;font-size:22px;margin-bottom:16px}
.card h3{font-size:19px;margin-bottom:6px}.card p{color:var(--muted);font-size:15px}
.split{display:grid;grid-template-columns:1.1fr .9fr;gap:48px;align-items:center}
.photo{aspect-ratio:4/3;border-radius:24px;background:linear-gradient(135deg,color-mix(in srgb,var(--a) 35%,#f5e6d3),#f5e6d3);display:grid;place-items:center;font-size:72px}
.hours{background:var(--ink);color:#fafaf9;border-radius:28px;padding:48px}.hours dl{display:grid;grid-template-columns:auto 1fr;gap:10px 32px;margin-top:20px}.hours dt{color:#a8a29e}
.order{margin-top:28px;background:#fff;border:1px solid #e7e5e4;border-radius:28px;padding:40px;display:grid;gap:14px}.order label{display:grid;gap:6px;font-weight:600;font-size:.95rem}.order input,.order textarea{font:inherit;padding:12px 14px;border:1px solid #d6d3d1;border-radius:12px}.order .btn{justify-self:start;border:0;cursor:pointer}
.new{background:var(--a);color:#fff;text-align:center;padding:10px;font-size:14px;font-weight:600}
footer{border-top:1px solid #0000000f;padding:36px 0;color:var(--muted);font-size:14px}footer .wrap{display:flex;justify-content:space-between;flex-wrap:wrap;gap:12px}
.reveal{opacity:0;transform:translateY(24px);transition:opacity .8s ease,transform .8s ease}.reveal.in{opacity:1;transform:none}
@media (max-width:760px){nav ul{display:none}.split{grid-template-columns:1fr}}
@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}.reveal{opacity:1;transform:none}}
</style></head><body>
${refresh ? `<div class="new">New this month: seasonal menu (update ${version})</div>` : ""}
<nav><div class="wrap"><div class="logo">${name}<span>.</span></div><ul><li><a href="#menu">Menu</a></li><li><a href="#about">About</a></li><li><a href="#visit">Visit</a></li></ul><a class="btn" href="#visit">Order ahead</a></div></nav>
<header><div class="wrap"><span class="tag">${refresh ? "Seasonal menu" : "Open today"}</span><h1>${headline}</h1><p>${sub}</p>
<div class="cta"><a class="btn" href="#menu">See the menu</a><a class="btn ghost" href="#visit">Find us</a></div></div></header>
<section id="menu"><div class="wrap"><h2 class="reveal">What we make</h2><p class="lead reveal">A few favorites. Ask in store for today's specials.</p>
<div class="grid">
<div class="card reveal"><div class="icon">🥖</div><h3>Breads</h3><p>Slow-rise loaves baked fresh each morning.</p></div>
<div class="card reveal"><div class="icon">🥐</div><h3>Pastries</h3><p>Flaky, buttery and gone by noon.</p></div>
<div class="card reveal"><div class="icon">🎂</div><h3>Custom cakes</h3><p>Birthdays, weddings and everything between. Order [X] days ahead.</p></div>
</div></div></section>
<section id="about"><div class="wrap split"><div class="reveal"><h2>A neighborhood favorite</h2><p class="lead">[Add a sentence or two about your story: who you are, when you started and what makes you different.]</p></div><div class="photo reveal" aria-hidden="true">🍞</div></div></section>
<section id="visit"><div class="wrap"><div class="hours reveal"><h2>Come visit</h2><dl><div data-webster-todo style="display:contents"><dt>Address</dt><dd>[Your address]</dd></div><dt>Hours</dt><dd>[Your opening hours]</dd><dt>Phone</dt><dd>[Your phone number]</dd></dl><div class="cta"><a class="btn" href="mailto:[your email]">Email us to order</a></div></div>
<form class="order reveal" data-lead="order"><h2>Pre-order for pickup</h2><label>Your name<input name="name" required></label><label>Email<input name="email" type="email" required></label><label>Phone<input name="phone"></label><label>Pickup day<input name="pickup_day" placeholder="Saturday"></label><label>What would you like?<textarea name="message" rows="3"></textarea></label><button type="submit" class="btn">Send pre-order</button></form></div></section>
<footer><div class="wrap"><span>© ${name}</span><span>Made with Webster</span></div></footer>
<script>const io=new IntersectionObserver(e=>e.forEach(x=>{if(x.isIntersecting){x.target.classList.add("in");io.unobserve(x.target)}}),{threshold:.15});document.querySelectorAll(".reveal").forEach(el=>io.observe(el));</script>
</body></html>`;
}
