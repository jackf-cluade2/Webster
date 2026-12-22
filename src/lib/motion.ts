// Animations the agent can build with. Each one is real code that scripts/site-quality/motion.mts puts on a
// page and checks on a computer and a phone, and the same code goes into the agent's prompt. PICTURE stands
// for one of the site's pictures. To add one: add it here, run that script and look at it.

/** First in <head>. Without it (no JavaScript, or a visitor who asked for less motion) every animation shows its calm layout. */
export const MOTION_SWITCH = `<script>if(!matchMedia("(prefers-reduced-motion:reduce)").matches)document.documentElement.classList.add("move")</script>`;

/** Shared by every animation below, so each stays short. */
export const MOTION_BASE = String.raw`const still=matchMedia("(prefers-reduced-motion:reduce)").matches,clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)),$$=s=>document.querySelectorAll(s);
// progress(el,fn): fn(0..1) while a tall pinned section scrolls by, or while any other element crosses the screen
const jobs=[];let queued=0;const tick=()=>{queued=0;for(const[el,fn]of jobs){const r=el.getBoundingClientRect(),h=innerHeight;fn(r.height>h*1.3?clamp(-r.top/(r.height-h)):clamp((h-r.top)/(h+r.height)))}},queue=()=>{queued||=requestAnimationFrame(tick)};
const progress=(el,fn)=>{if(!still){jobs.push([el,fn]);queue()}};addEventListener("scroll",queue,{passive:true});addEventListener("resize",queue);
// paint(canvas,fn): fn(ctx,width,height,seconds,step) every frame at the screen's real pixels, paused off screen
function paint(c,fn){if(still)return;const x=c.getContext("2d");let on=0,last=0,D=1;const fit=()=>{D=Math.min(2,devicePixelRatio);c.width=c.clientWidth*D;c.height=c.clientHeight*D},loop=t=>{if(!on)return;const s=t/1000,d=Math.min(.05,s-last);last=s;x.setTransform(D,0,0,D,0,0);x.clearRect(0,0,c.clientWidth,c.clientHeight);fn(x,c.clientWidth,c.clientHeight,s,d);requestAnimationFrame(loop)};fit();addEventListener("resize",fit);new IntersectionObserver(e=>{const was=on;on=e[e.length-1].isIntersecting;if(on&&!was)requestAnimationFrame(loop)}).observe(c)}`;

export const MOTION_BASE_CSS = String.raw`.move .pin{height:240vh}.pin>div{position:relative;height:100vh;height:100svh;overflow:clip}.move .pin>div{position:sticky;top:0}.full{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}`;

export type MotionRecipe = {
  id: string;
  name: string;
  /** How an owner would ask for it in plain words. */
  ask: string;
  /** When it suits a site, for the agent. */
  use: string;
  html: string;
  css: string;
  js: string;
};

export const MOTION: MotionRecipe[] = [
  {
    id: "grow",
    name: "Picture grows to fill the screen",
    ask: "Make the big picture grow to fill the screen as people scroll.",
    use: "Opens up a hero product, dish, room or place. Suits any trade.",
    html: `<section class="grow pin"><div><img class="full" src="PICTURE" alt=""><h2>One line about it</h2></div></section>`,
    css: `.grow img{clip-path:inset(calc(26%*(1 - var(--p,1))) calc(30%*(1 - var(--p,1))) round 8px);transform:scale(calc(1.2 - .2*var(--p,1)))}.grow h2{position:absolute;inset:auto 6vw 12vh;color:#fff;text-shadow:0 2px 40px #000a}`,
    js: `$$(".grow").forEach(e=>progress(e,p=>e.style.setProperty("--p",clamp(p*1.6))));`,
  },
  {
    id: "story",
    name: "Pinned pictures that tell a story",
    ask: "Tell how it works step by step, with the picture changing at each step.",
    use: "How a visit goes, how it's made, a day in the shop. Two to four steps.",
    html: `<section class="story pin"><div><img class="full" src="PICTURE" alt=""><img class="full" src="PICTURE" alt=""><ol><li>First step</li><li>Second step</li></ol></div></section>`,
    css: `.move .story img{transition:opacity .9s,transform 1.6s cubic-bezier(.2,.7,.2,1)}.move .story img:not(.on){opacity:0;transform:scale(1.08)}.move .story>div:after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,#000b,#0000 65%)}.story ol{margin:0;padding:5vh 6vw;list-style:none;font-size:clamp(1.8rem,4vw,7rem);line-height:1.35}.move .story ol{position:absolute;z-index:1;left:6vw;top:50%;translate:0 -50%;padding:0;color:#fff}.story li{transition:opacity .5s,translate .7s cubic-bezier(.2,.7,.2,1)}.move .story li:not(.on){opacity:.6;translate:-8px 0}html:not(.move) .story>div{height:auto}html:not(.move) .story img{position:static;display:block;height:60vh}`,
    js: `$$(".story").forEach(e=>{const im=e.querySelectorAll("img"),li=e.querySelectorAll("li"),show=i=>{im.forEach((m,k)=>m.classList.toggle("on",k===Math.min(i,im.length-1)));li.forEach((l,k)=>l.classList.toggle("on",k===i))};show(0);progress(e,p=>show(Math.min(li.length-1,Math.floor(p*li.length))))});`,
  },
  {
    id: "curtain",
    name: "One picture wipes into the next",
    ask: "Wipe from one photo to another as people scroll.",
    use: "Day to night, raw to finished material, summer to winter. Never as proof of the business's own work unless the owner's photos show it.",
    html: `<section class="curtain pin"><div><img class="full" src="PICTURE" alt=""><img class="full top" src="PICTURE" alt=""><i></i></div></section>`,
    css: `.curtain .top{clip-path:inset(0 0 0 calc(100% - 100%*var(--p,.5)))}.curtain i{position:absolute;inset:0;border-left:2px solid #fff;translate:calc(100% - 100%*var(--p,.5)) 0}`,
    js: `$$(".curtain").forEach(e=>progress(e,p=>e.style.setProperty("--p",clamp(p*1.3-.12))));`,
  },
  {
    id: "depth",
    name: "Layers with real depth",
    ask: "Make the first screen feel 3D, with layers that move with the mouse.",
    use: "First screens with a strong picture. Layers drift apart with the pointer and as you scroll.",
    html: `<section class="depth"><img class="full" data-z="-1" src="PICTURE" alt=""><h2 data-z=".6">Big words</h2><p data-z="1.4">A smaller line closer to you</p></section>`,
    css: `.depth{position:relative;min-height:100vh;min-height:100svh;overflow:clip;display:grid;place-content:center;text-align:center;color:#fff}.depth>*{will-change:transform}.depth img{scale:1.12;filter:brightness(.62)}.depth h2,.depth p{position:relative;margin:.2em 5vw;text-shadow:0 2px 40px #000a}`,
    js: `$$(".depth").forEach(e=>{const L=[...e.querySelectorAll("[data-z]")];let x=0,y=0,tx=0,ty=0,s=.5,run=0;const go=()=>{x+=(tx-x)*.07;y+=(ty-y)*.07;L.forEach(l=>{const z=+l.dataset.z;l.style.transform="translate3d("+x*z*26+"px,"+(y*z*18+(.5-s)*z*110)+"px,0)"});run=Math.abs(tx-x)+Math.abs(ty-y)>.002?requestAnimationFrame(go):0},wake=()=>{run||=requestAnimationFrame(go)};progress(e,p=>{s=p;wake()});if(!still)e.addEventListener("pointermove",v=>{if(v.pointerType==="touch")return;tx=.5-v.clientX/innerWidth;ty=.5-v.clientY/innerHeight;wake()})});`,
  },
  {
    id: "ripple",
    name: "Water ripples across a picture",
    ask: "Make the photo ripple like water when you touch it.",
    use: "Spa, pool, plumber, boats, fishing, drinks. The picture bends like water where you touch it. It falls back to the plain picture if WebGL isn't there.",
    html: `<section class="ripple"><img class="full" src="PICTURE" crossorigin="anonymous" alt=""><canvas class="full" aria-hidden="true"></canvas></section>`,
    css: `.ripple{position:relative;height:100vh;height:100svh;overflow:clip}`,
    js: String.raw`$$(".ripple").forEach(e=>{const c=e.querySelector("canvas"),im=e.querySelector("img"),plain=()=>{if(im.crossOrigin!==null){im.removeAttribute("crossorigin");im.src=im.src}};im.complete&&!im.naturalWidth?plain():im.addEventListener("error",plain,{once:true});const g=!still&&c.getContext("webgl");if(!g)return;const sh=(t,s)=>{const o=g.createShader(t);g.shaderSource(o,s);g.compileShader(o);return o},P=g.createProgram();
g.attachShader(P,sh(g.VERTEX_SHADER,"attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0,1);}"));
g.attachShader(P,sh(g.FRAGMENT_SHADER,"precision highp float;varying vec2 v;uniform sampler2D T;uniform vec2 S,C;uniform vec3 R[8];void main(){vec2 p=vec2(v.x,1.-v.y),d=vec2(0);float l=0.;for(int i=0;i<8;i++){float t=R[i].z;if(t<0.||t>4.)continue;vec2 q=(p-R[i].xy)*S/S.y;float r=length(q)+.0001,f=r-t*.32,w=sin(f*46.)*exp(-f*f*90.)*exp(-t*1.1);d+=q/r*w;l+=w;}d+=vec2(sin(p.y*21.+R[0].z),cos(p.x*17.+R[0].z))*.02;vec2 u=(p-.5)*C+.5+d*.022;gl_FragColor=vec4(texture2D(T,u).rgb+l*.13,1.);}"));
g.linkProgram(P);g.useProgram(P);g.bindBuffer(g.ARRAY_BUFFER,g.createBuffer());g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),g.STATIC_DRAW);g.enableVertexAttribArray(0);g.vertexAttribPointer(g.getAttribLocation(P,"a"),2,g.FLOAT,false,0,0);
const U=n=>g.getUniformLocation(P,n),W=Array.from({length:8},()=>[.5,.5,-9]);let k=0,on=0,next=0,ok=0;const drop=(x,y)=>{W[k++%8]=[x,y,performance.now()/1000]},
fit=()=>{const D=Math.min(2,devicePixelRatio);c.width=c.clientWidth*D;c.height=c.clientHeight*D;g.viewport(0,0,c.width,c.height);const a=c.width/c.height/(im.naturalWidth/im.naturalHeight);g.uniform2f(U("S"),c.width,c.height);g.uniform2f(U("C"),Math.min(1,a),Math.min(1,1/a))},
start=()=>{try{g.bindTexture(g.TEXTURE_2D,g.createTexture());g.texImage2D(g.TEXTURE_2D,0,g.RGB,g.RGB,g.UNSIGNED_BYTE,im);for(const[a,b]of[[g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE],[g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE],[g.TEXTURE_MIN_FILTER,g.LINEAR]])g.texParameteri(g.TEXTURE_2D,a,b);ok=1;fit();addEventListener("resize",fit);requestAnimationFrame(draw)}catch{c.remove()}},
draw=ms=>{if(!on||!ok)return;const t=ms/1000;if(t>next){next=t+2.4;drop(.2+Math.random()*.6,.3+Math.random()*.5)}g.uniform3fv(U("R"),W.flatMap(r=>[r[0],r[1],Math.max(-1,t-r[2])]));g.drawArrays(g.TRIANGLES,0,3);requestAnimationFrame(draw)};
let was=0;e.addEventListener("pointermove",v=>{if(v.timeStamp-was<110)return;was=v.timeStamp;const b=e.getBoundingClientRect();drop((v.clientX-b.left)/b.width,(v.clientY-b.top)/b.height)});new IntersectionObserver(n=>{const o=on;on=n[n.length-1].isIntersecting;if(on&&!o)requestAnimationFrame(draw)}).observe(e);im.complete&&im.naturalWidth?start():im.addEventListener("load",start,{once:true})});`,
  },
  {
    id: "wipe",
    name: "Wipe it clean",
    ask: "Cover the photo in dust that people can wipe clean.",
    use: "Cleaning, detailing, windows, glasses, restoration. A film of dust covers the picture; a cloth makes the first pass, then visitors wipe it themselves. Set data-film to the film's color.",
    html: `<section class="wipe"><img class="full" src="PICTURE" alt=""><canvas class="full" data-film="120,104,88" aria-hidden="true"></canvas></section>`,
    css: `.wipe{position:relative;height:100vh;height:100svh;overflow:clip}.wipe canvas{touch-action:pan-y}`,
    js: String.raw`$$(".wipe canvas").forEach(c=>{if(still)return;const x=c.getContext("2d"),D=Math.min(2,devicePixelRatio),W=c.width=c.clientWidth*D,H=c.height=c.clientHeight*D,n=document.createElement("canvas");n.width=n.height=256;const k=n.getContext("2d"),d=k.createImageData(256,256);for(let i=0;i<d.data.length;i+=4){const v=Math.random();d.data[i]=d.data[i+1]=d.data[i+2]=v>.5?205:30;d.data[i+3]=v*v*v*62}k.putImageData(d,0,0);x.fillStyle="rgba("+c.dataset.film+",.84)";x.fillRect(0,0,W,H);for(const s of[1,2.7,9]){x.save();x.scale(s*D,s*D);x.fillStyle=x.createPattern(n,"repeat");x.fillRect(0,0,W,H);x.restore()}
x.globalCompositeOperation="destination-out";x.lineCap="round";const rub=(a,b,r)=>{for(const[q,o]of[[1,.18],[.86,.3],[.7,.7]]){x.lineWidth=r*2*q;x.strokeStyle="rgba(0,0,0,"+o+")";x.beginPath();x.moveTo(...a);x.lineTo(...b);x.stroke()}};
let mine=0,t0=0,prev,last;const path=v=>{const q=v*5,i=Math.min(4,q|0),f=.5-Math.cos((q-i)*Math.PI)/2,l=i%2?1-f:f;return[(-.06+l*1.12)*W,(.12+i*.19+Math.sin(l*Math.PI)*.05)*H]},cloth=t=>{t0||=t+500;const v=clamp((t-t0)/3800);if(v>0){const b=path(v);rub(prev||b,b,H*.115);prev=b}if(v<.8&&!mine)requestAnimationFrame(cloth)};
new IntersectionObserver((e,o)=>{if(e[0].isIntersecting){o.disconnect();requestAnimationFrame(cloth)}},{threshold:.5}).observe(c);const at=e=>{const b=c.getBoundingClientRect();return[(e.clientX-b.left)*D,(e.clientY-b.top)*D]};const wide=c.clientWidth;addEventListener("resize",()=>{if(c.clientWidth!==wide)c.remove()});c.addEventListener("pointerdown",e=>last=at(e));c.addEventListener("pointerleave",()=>last=0);c.addEventListener("pointermove",e=>{const p=at(e);if(last){mine=1;rub(last,p,H*.07)}last=p})});`,
  },
  {
    id: "air",
    name: "Steam, dust, rain, snow or embers over a picture",
    ask: "Add steam (or dust, rain, snow or embers) over the photo.",
    use: "Set data-air. steam: coffee, food, spa. dust: wood, bakery, library, barn. rain: roofing, umbrellas, cozy places. snow: winter, ski, holidays. embers: grill, forge, fireplace.",
    html: `<section class="air"><img class="full" src="PICTURE" alt=""><canvas class="full" data-air="steam" aria-hidden="true"></canvas></section>`,
    css: `.air{position:relative;height:100vh;height:100svh;overflow:clip}.air canvas{pointer-events:none}`,
    js: String.raw`$$("[data-air]").forEach(c=>{const kind=c.dataset.air,R=(a,b)=>a+Math.random()*(b-a),dot=document.createElement("canvas"),k=dot.getContext("2d");dot.width=dot.height=96;const q=k.createRadialGradient(48,48,0,48,48,48),rgb=kind==="embers"?"255,150,60":"255,248,238";q.addColorStop(0,"rgba("+rgb+",.9)");q.addColorStop(.35,"rgba("+rgb+",.35)");q.addColorStop(1,"rgba("+rgb+",0)");k.fillStyle=q;k.fillRect(0,0,96,96);
const S={steam:[26,.11,-1],dust:[80,.02,-1],rain:[170,1.5,1],snow:[120,.09,1],embers:[60,.2,-1]}[kind],A=Array.from({length:S[0]},()=>({x:Math.random(),y:Math.random(),z:R(.35,1),w:R(0,6.3)}));
paint(c,(x,w,h,t,d)=>{x.globalCompositeOperation="screen";for(const p of A){p.y+=d*S[1]*S[2]*p.z;if(p.y<-.1||p.y>1.1){p.y=S[2]>0?-.1:1.1;p.x=Math.random()}const sway=Math.sin(t*.6+p.w),X=p.x*w,Y=p.y*h;if(kind==="rain"){x.globalAlpha=.28*p.z;x.strokeStyle="#e8f4ff";x.lineWidth=p.z*1.2;x.beginPath();x.moveTo(X,Y);x.lineTo(X-5*p.z,Y+34*p.z);x.stroke();continue}
let r=p.z*3;if(kind==="steam"){r=Math.max(w,h)*(.05+.13*(1-p.y));x.globalAlpha=.34*Math.sin(clamp(p.y)*Math.PI)}else if(kind==="snow"){r=p.z*6;x.globalAlpha=.85*p.z}else if(kind==="embers"){r=p.z*5;x.globalAlpha=(.5+.5*Math.sin(t*7+p.w))*clamp(p.y*1.4)}else x.globalAlpha=.3+.3*sway;const tall=kind==="steam"?2.4:1;x.drawImage(dot,X+sway*w*.02*p.z-r,Y-r*tall,r*2,r*2*tall)}})});`,
  },
  {
    id: "fill",
    name: "Liquid rises and falls as you scroll",
    ask: "Fill the screen with water that drains away as people scroll.",
    use: "Plumber, pool, bar, brewery, juice, coffee, paint. Set data-liquid to the liquid's color.",
    html: `<section class="fill pin"><div><img class="full" src="PICTURE" alt=""><canvas class="full" data-liquid="20,102,128" aria-hidden="true"></canvas></div></section>`,
    css: `.fill canvas{pointer-events:none}`,
    js: String.raw`$$(".fill").forEach(e=>{let goal=.35,level=0;const c=e.querySelector("canvas"),L=c.dataset.liquid;progress(e,p=>goal=.62*(1-p));const B=Array.from({length:44},()=>({x:Math.random(),y:Math.random(),r:.6+Math.random()*2.4}));paint(c,(x,w,h,t,d)=>{level+=(goal-level)*.05;if(level<.004)return;const top=h*(1-level),edge=(k,o)=>{x.beginPath();for(let i=0;i<=80;i++){const q=i/80*w/h;x.lineTo(i/80*w,top+o+(Math.sin(q*4+t*1.1+k)*.5+Math.sin(q*9-t*1.6+k)*.26)*h*.013)}},body=()=>{x.lineTo(w,h);x.lineTo(0,h);x.closePath();x.fill()};x.fillStyle="rgba("+L+",.28)";edge(2,-h*.008);body();const g=x.createLinearGradient(0,top,0,h);g.addColorStop(0,"rgba("+L+",.5)");g.addColorStop(1,"rgba("+L+",.92)");x.fillStyle=g;edge(0,0);body();x.strokeStyle="#ffffff66";x.lineWidth=.8;for(const b of B){b.y-=d*.09*b.r;if(b.y<0){b.y=1;b.x=Math.random()}x.beginPath();x.arc(b.x*w,top+b.y*(h-top)+12,b.r,0,7);x.stroke()}x.strokeStyle="#ffffffd0";x.lineWidth=1.6;edge(0,0);x.stroke()})});`,
  },
  {
    id: "spotlight",
    name: "A light you move over a dark picture",
    ask: "Make a dark photo with a light that follows the mouse.",
    use: "Bars, night venues, jewelry, security, escape rooms, galleries. The light drifts by itself for a few seconds, then rests.",
    html: `<section class="spot"><img class="full" src="PICTURE" alt=""><h2>Look closer</h2></section>`,
    css: `.spot{position:relative;height:100vh;height:100svh;overflow:clip;display:grid;place-items:end start;color:#fff}.spot:before{content:"";position:absolute;inset:0;z-index:1;background:linear-gradient(0deg,#000a,#0000 60%)}.move .spot:before{background:radial-gradient(circle 46vmin at var(--x,62%) var(--y,42%),#0000,#000c 70%,#000d)}.spot h2{position:relative;z-index:2;margin:0;padding:10vh 6vw}`,
    js: `$$(".spot").forEach(e=>{if(still)return;let x=.62,y=.42,tx=x,ty=y,free=1,on=0,run=0,t0=0;const go=t=>{t0||=t;const drift=free&&t-t0<9000;if(drift){tx=.5+.28*Math.sin(t/2300);ty=.45+.16*Math.cos(t/1700)}x+=(tx-x)*.08;y+=(ty-y)*.08;e.style.setProperty("--x",x*100+"%");e.style.setProperty("--y",y*100+"%");run=on&&(drift||Math.abs(tx-x)+Math.abs(ty-y)>.001)?requestAnimationFrame(go):0},wake=()=>{run||=requestAnimationFrame(go)};e.addEventListener("pointermove",v=>{if(v.pointerType==="touch")return;const b=e.getBoundingClientRect();free=0;tx=(v.clientX-b.left)/b.width;ty=(v.clientY-b.top)/b.height;wake()});new IntersectionObserver(n=>{on=n[n.length-1].isIntersecting;if(on)wake()}).observe(e)});`,
  },
  {
    id: "rise",
    name: "Headline lines rise into place",
    ask: "Make the headlines slide up into place.",
    use: "Main headlines. One span per line, with the words in an <i>.",
    html: `<h2 class="rise"><span><i>First line</i></span><span><i>Second line</i></span></h2>`,
    css: `.rise span{display:block;overflow:clip;overflow-clip-margin:.14em}.rise i{display:block;font-style:normal;transition:transform 1.1s cubic-bezier(.2,.7,.2,1)}.rise span+span i{transition-delay:.12s}.move .rise:not(.in) i{transform:translateY(115%)}@media(prefers-reduced-motion:reduce){.move .rise i{transform:none!important;transition:none}}`,
    js: `$$(".rise").forEach(e=>new IntersectionObserver((n,o)=>{if(n[0].isIntersecting){e.classList.add("in");o.disconnect()}},{threshold:.3}).observe(e));`,
  },
  {
    id: "words",
    name: "A statement that lights up word by word",
    ask: "Make a sentence light up word by word as people scroll.",
    use: "One strong sentence between two busier sections. Suits any trade.",
    html: `<p class="words">One honest sentence about why this business does what it does, in the owner's own words.</p>`,
    css: `.words{font-size:clamp(1.9rem,4.6vw,9rem);line-height:1.18;letter-spacing:-.03em;max-width:20em;margin:22vh auto;padding:0 6vw}.words span{transition:opacity .35s}.words .dim{opacity:.32}`,
    js: `$$(".words").forEach(e=>{if(still)return;const w=e.textContent.trim().split(/\\s+/).map(t=>{const s=document.createElement("span");s.textContent=t;return s});e.replaceChildren(...w.flatMap(s=>[s," "]));progress(e,p=>w.forEach((s,i)=>s.classList.toggle("dim",(p-.22)/.38<i/w.length)))});`,
  },
  {
    id: "count",
    name: "Numbers that roll up",
    ask: "Make our prices and numbers count up.",
    use: "Prices, hours, distances or sizes the owner gave. Never made-up statistics. The real number is in the HTML.",
    html: `<p class="count">Open until <b data-count>11</b> every night, from $<b data-count>45</b></p>`,
    css: `.count{font-size:clamp(1.9rem,5vw,9rem);line-height:1.15;letter-spacing:-.03em;padding:20vh 6vw;margin:0}.count b{font-weight:inherit;font-variant-numeric:tabular-nums}`,
    js: `$$("[data-count]").forEach(e=>{if(still)return;const own=e.textContent,end=parseFloat(own.replace(/,/g,"")),dec=(own.split(".")[1]||"").length,put=v=>e.textContent=v.toLocaleString("en-US",{useGrouping:own.includes(","),minimumFractionDigits:dec,maximumFractionDigits:dec});new IntersectionObserver((n,o)=>{if(!n[0].isIntersecting)return;o.disconnect();let t0;const go=t=>{t0??=t;const k=clamp((t-t0)/1500);if(k<1){put(end*(1-Math.pow(1-k,4)));requestAnimationFrame(go)}else e.textContent=own};requestAnimationFrame(go)},{threshold:.6}).observe(e)});`,
  },
  {
    id: "sideways",
    name: "Gallery that travels sideways",
    ask: "Make a gallery that slides sideways as people scroll.",
    use: "Menus, rooms, collections, services with pictures. Three or more. On a phone it is a normal swipe row.",
    html: `<section class="side pin"><div tabindex="0" role="region" aria-label="Gallery"><ul><li><img src="PICTURE" alt=""><h3>First</h3></li><li><img src="PICTURE" alt=""><h3>Second</h3></li><li><img src="PICTURE" alt=""><h3>Third</h3></li></ul></div></section>`,
    css: `.side ul{display:flex;gap:3vw;height:100%;align-items:center;margin:0;padding:0 6vw;list-style:none;width:max-content;will-change:transform}.side li{width:min(62vw,110vh)}.side img{display:block;width:100%;height:66vh;object-fit:cover;border-radius:8px}.side h3{margin:1rem 0 0;font-size:clamp(1.4rem,2vw,4rem)}@media(max-width:800px){.move .side.pin{height:auto}.side.pin>div{height:auto!important;padding:3rem 0;overflow-x:auto;scroll-snap-type:x mandatory}.side ul{transform:none!important}.side li{width:80vw;scroll-snap-align:center}.side img{height:52vh}}html:not(.move) .side.pin>div{overflow-x:auto}`,
    js: `$$(".side").forEach(e=>{const u=e.querySelector("ul");if(!still)u.addEventListener("focusin",v=>{const m=u.scrollWidth-innerWidth,r=e.getBoundingClientRect();if(r.height>innerHeight*1.3)scrollTo(0,scrollY+r.top+(r.height-innerHeight)*clamp(v.target.closest("li").offsetLeft/m))});progress(e,p=>u.style.transform="translate3d("+-p*Math.max(0,u.scrollWidth-innerWidth)+"px,0,0)")});`,
  },
  {
    id: "stack",
    name: "Panels that stack like cards",
    ask: "Stack our services like cards as people scroll.",
    use: "Two to five services, rooms or steps, each worth a big picture.",
    html: `<section class="stack"><article><img class="full" src="PICTURE" alt=""><h3>First</h3></article><article><img class="full" src="PICTURE" alt=""><h3>Second</h3></article></section>`,
    css: `.stack{padding:6vh 4vw 12vh}.stack article{position:sticky;top:calc(9vh + var(--i,0)*18px);height:78vh;margin-bottom:10vh;border-radius:16px;overflow:clip;color:#fff;transform:scale(calc(1 - .06*var(--p,0)));transform-origin:50% 0;box-shadow:0 -10px 50px #0004}.stack article:after{content:"";position:absolute;inset:0;background:linear-gradient(0deg,#000b,#0000 55%)}.stack h3{position:absolute;z-index:1;left:0;bottom:0;margin:0;padding:clamp(1.4rem,4vw,6rem);font-size:clamp(1.9rem,4.4vw,8rem);line-height:1}`,
    js: `$$(".stack").forEach(s=>{const a=[...s.children];a.forEach((e,i)=>{e.style.setProperty("--i",i);if(a[i+1])progress(a[i+1],()=>{const r=a[i+1].getBoundingClientRect();e.style.setProperty("--p",clamp(1-(r.top-innerHeight*.12)/(innerHeight*.8)))})})});`,
  },
  {
    id: "draw",
    name: "A line that draws itself",
    ask: "Draw a line across the page as people scroll.",
    use: "Routes, plans, stitching, wiring, a mountain or skyline, a signature. Use a path that means something for the trade.",
    html: `<div class="draw"><svg viewBox="0 0 1200 420" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path pathLength="1" d="M10 380 190 250 280 310 470 90 590 230 690 160 860 330 980 210 1190 380"/></svg></div>`,
    css: `.draw{padding:14vh 6vw}.draw svg{display:block;width:100%;height:auto}@media(max-width:800px){.draw svg{stroke-width:8}}.draw path{stroke-dasharray:1 1;stroke-dashoffset:calc(1 - var(--p,1))}`,
    js: `$$(".draw").forEach(e=>progress(e,p=>e.style.setProperty("--p",clamp((p-.12)/.5))));`,
  },
  {
    id: "peek",
    name: "Pictures that appear beside a list",
    ask: "Show a photo when people move over each item in the list.",
    use: "Menus, services, team areas, projects. Moving over a row shows its picture by the pointer. On a phone, or for keyboard users, the picture sits in the row. When a row is a link, drop its tabindex.",
    html: `<ul class="peek"><li tabindex="0"><span>First</span><img src="PICTURE" alt=""></li><li tabindex="0"><span>Second</span><img src="PICTURE" alt=""></li><li tabindex="0"><span>Third</span><img src="PICTURE" alt=""></li></ul>`,
    css: `.peek{list-style:none;margin:0;padding:12vh 6vw}.peek li{display:flex;align-items:center;justify-content:space-between;border-top:1px solid;padding:clamp(1.2rem,2.6vw,5rem) 0;font-size:clamp(1.7rem,3.6vw,7rem);line-height:1.1}.peek span{transition:translate .6s cubic-bezier(.2,.7,.2,1)}.peek img{width:34vw;height:22vw;max-width:150px;max-height:96px;object-fit:cover;border-radius:6px}@media(hover:hover) and (min-width:801px){.move .peek li:hover span{translate:2vw 0}.move .peek li:not(:focus-visible,:has(:focus-visible)) img{position:fixed;left:0;top:0;z-index:5;width:24vw;height:16vw;max-width:none;max-height:none;pointer-events:none;opacity:0;scale:.86;transition:opacity .35s,scale .6s cubic-bezier(.2,.7,.2,1)}.move .peek li:not(:focus-visible,:has(:focus-visible)):hover img{opacity:1;scale:1}.move .peek li:is(:focus-visible,:has(:focus-visible)) img{translate:none!important}}`,
    js: `$$(".peek").forEach(e=>{if(still)return;let x=0,y=0,tx=0,ty=0,run=0;const im=e.querySelectorAll("img"),go=()=>{x+=(tx-x)*.14;y+=(ty-y)*.14;im.forEach(m=>m.style.translate=x+"px "+y+"px");run=Math.abs(tx-x)+Math.abs(ty-y)>.3?requestAnimationFrame(go):0};if(matchMedia("(hover:hover) and (min-width:801px)").matches)e.addEventListener("pointermove",v=>{tx=clamp(v.clientX+28,0,innerWidth*.74);ty=clamp(v.clientY-innerWidth*.08,0,innerHeight-innerWidth*.16);run||=requestAnimationFrame(go)})});`,
  },
];

/** The part of the agent's prompt that teaches it these animations. */
export const MOTION_GUIDE = `Animations you can build
These are tested and run in the sandbox. Pick the one to three that say something about this business, and leave the rest: a page with every trick feels cheap. Rename, restyle, combine and re-time them so they belong to this site, and invent your own when the idea calls for it or the owner asks for something else. If the owner describes an animation, build exactly that. Take only the parts of the shared code you use.

Put this first in <head>. The class "move" is there only when JavaScript runs and the visitor hasn't asked for less motion, so without it everything shows in a calm layout:
${MOTION_SWITCH}

Shared CSS:
${MOTION_BASE_CSS}

Shared JS:
${MOTION_BASE}

${MOTION.map((m) => `${m.name}. ${m.use}\n${m.html}\n<style>${m.css}</style>\n<script>${m.js}</script>`).join("\n\n")}`;
