// Impulskarten-Spiel: mischen, frei ziehen, Portal öffnen, Karte lesen.
// Eigene kleine 3D-Grafik (WebGL 2), keine fremden Bibliotheken, keine Daten nach außen.
(() => {
'use strict';
const KARTEN = window.IMPULSKARTEN, N = KARTEN.length, $ = (s) => document.querySelector(s);
const spiel = $('.spiel'), tisch = $('.tisch'), welt = $('.welt'), poster = welt.querySelector('img'), film = welt.querySelector('video'), satz = $('.satz'), hinweis = $('.hinweis'), wahlBox = $('.wahl'), karteEl = $('.karte'), kern = $('.kern'), vorneBild = $('.vorne img'), glaenze = document.querySelectorAll('.glanz'), botschaft = $('.botschaft'), grossTaste = $('.gross');
const RUHIG = matchMedia('(prefers-reduced-motion: reduce)').matches, PFAD = 'assets/impulskarten/', PARAM = new URLSearchParams(location.search);
const TEXTE = { mischen: 'Atme tief durch. Die Karten werden für dich gemischt.', wahl: 'Welche Karte ruft dich?', tippMaus: 'Fahre über die Karten und zieh eine heraus.', tippFinger: 'Streiche über die Karten und zieh deine nach oben heraus.' };

// ---------- Rechenhilfen ----------
const klemm = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), misch = (a, b, k) => a + (b - a) * k, weich = (a, b, x) => { x = klemm((x - a) / (b - a)); return x * x * (3 - 2 * x); }, TAU = Math.PI * 2;
const zufall = (a = 0, b = 1) => a + Math.random() * (b - a);
const echt = (n) => { const u = new Uint32Array(1), g = Math.floor(4294967296 / n) * n; do crypto.getRandomValues(u); while (u[0] >= g); return u[0] % n; };   // gleichmäßiger Zufall
const gemischt = (n) => { const a = Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--) { const j = echt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const v = { plus: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], minus: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mal: (a, k) => [a[0] * k, a[1] * k, a[2] * k], kreuz: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], punkt: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], norm: (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, misch: (a, b, k) => [misch(a[0], b[0], k), misch(a[1], b[1], k), misch(a[2], b[2], k)] };
const qAchse = (x, y, z, w) => { const s = Math.sin(w / 2); return [x * s, y * s, z * s, Math.cos(w / 2)]; };
const qMal = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qLage = (yaw, pitch, roll) => qMal(qMal(qAchse(0, 1, 0, yaw), qAchse(1, 0, 0, pitch)), qAchse(0, 0, 1, roll));
const qMisch = (a, b, k) => { const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], s = d < 0 ? -1 : 1, r = [0, 1, 2, 3].map((i) => misch(a[i], b[i] * s, k)), l = Math.hypot(...r); return r.map((x) => x / l); };
const qDreh = (q, p) => { const [x, y, z, w] = q, t = v.mal(v.kreuz([x, y, z], p), 2); return v.plus(v.plus(p, v.mal(t, w)), v.kreuz([x, y, z], t)); };
const FLACH = -Math.PI / 2, brumm = (m) => { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(m); };
const farbe = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };

const satt = (h) => farbe(h).map((x) => Math.pow(x, 1.75));   // Portalfarben kräftiger, damit sie beim Leuchten nicht weiß werden

// ---------- Grafik ----------
let mitteY = 0, gl = null, P = {}, geo = {}, B = 0, H = 0, dpr = 1, einfach = false;
const KB = .95, KH = KB * 16 / 9, DICK = .014, PORTAL = { ort: [0, 2.75, -6.4], a: 1.62, b: 2.16 };
const RAUSCH = `float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return s;}`;
const K_BREIT = [[-3.95, 0, -3.15, .62], [-4.55, 0, -2.45, .40], [3.95, 0, -3.15, .50], [4.55, 0, -2.40, .70]], K_HOCH = [[-1.45, 0, -3.42, .50], [-2.0, 0, -3.10, .32], [1.50, 0, -3.42, .36], [2.05, 0, -3.12, .54]]; let KERZEN = K_BREIT;
const LICHT = `uniform float T;uniform vec4 kz[4];uniform vec3 pf;uniform float pl;uniform vec3 po;
vec3 kerzen(vec3 w,vec3 n){vec3 s=vec3(0);for(int i=0;i<4;i++){vec3 d=kz[i].xyz+vec3(0.,kz[i].w+.16,0.)-w;float l=length(d);float f=.86+.14*sin(T*(7.+float(i))+float(i)*2.)*sin(T*4.3+float(i));s+=vec3(1.,.60,.27)*f*max(dot(n,d/l),0.)*1.9/(1.+l*l*.55);}return s;}
vec3 portal(vec3 w,vec3 n){vec3 d=po-w;float l=length(d);return pf*pl*max(dot(n,d/l)*.7+.3,0.)*14./(6.+l*l);}`;

const inArbeit = [];   // alle Programme zuerst anstoßen, dann gemeinsam abwarten: startet deutlich schneller
function programm(vs, fs) {
  const p = gl.createProgram(), sh = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([t, q]) => { const o = gl.createShader(t); gl.shaderSource(o, '#version 300 es\nprecision highp float;\n' + q); gl.compileShader(o); gl.attachShader(p, o); return o; });
  gl.linkProgram(p); const e = { p, u: {}, sh }; inArbeit.push(e); return e;
}
async function programmeFertig() {
  const x = gl.getExtension('KHR_parallel_shader_compile'); if (x) while (inArbeit.some((e) => !gl.getProgramParameter(e.p, x.COMPLETION_STATUS_KHR))) await new Promise((r) => setTimeout(r, 15));
  for (const { p, u, sh } of inArbeit) { if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(sh.map((o) => gl.getShaderInfoLog(o)).join('\n') + gl.getProgramInfoLog(p)); for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name.replace('[0]', '')] = gl.getUniformLocation(p, a.name); } }
}
function netz(daten, teile, index) { const vao = gl.createVertexArray(); gl.bindVertexArray(vao); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(daten), gl.STATIC_DRAW); const s = teile.reduce((a, x) => a + x, 0) * 4; let o = 0; teile.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, s, o); o += n * 4; }); if (index) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(index), gl.STATIC_DRAW); } gl.bindVertexArray(null); return { vao, n: index ? index.length : daten.length / (s / 4) }; }

async function grafik() {
  gl = tisch.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, powerPreference: 'high-performance' }); if (!gl) throw new Error('kein WebGL 2');
  // Raum und Tisch in einem Durchgang (Strahl trifft Tischebene)
  P.raum = programm(`layout(location=0)in vec2 p;out vec2 q;void main(){q=p;gl_Position=vec4(p,1.,1.);}`, `in vec2 q;out vec4 o;uniform vec3 au,re,ob,vo;uniform vec2 ta;uniform float hell;${LICHT}${RAUSCH}
float linie(float d,float b){return smoothstep(b*1.6,0.,abs(d))+.22*exp(-abs(d)*16.);}
float bluete(vec2 p){float s=9.;for(int i=0;i<6;i++){float a=float(i)*1.0471976;s=min(s,abs(length(p-1.55*vec2(cos(a),sin(a)))-1.55));}return min(s,abs(length(p)-1.55));}
vec3 raum(vec3 d){float y=d.y;vec3 c=mix(vec3(.125,.062,.165),vec3(.040,.022,.070),smoothstep(-.12,.5,y));vec2 p=d.xz/(abs(d.z)+.4);float n=fbm(vec2(d.x*2.2/(.4-d.z),y*3.2)+vec2(T*.012,2.));c+=vec3(.20,.10,.26)*smoothstep(.42,.85,n)*.55;c+=vec3(.26,.13,.10)*exp(-abs(y+.02)*7.)*.5;
 vec3 g=d*90.;vec3 k=floor(g);float h=h2(k.xy+k.z*17.3);if(h>.986){vec3 f=fract(g)-.5;c+=vec3(1.,.9,.75)*exp(-dot(f,f)*26.)*(.35+.4*sin(T*1.4+h*900.))*smoothstep(-.02,.2,y);}return c;}
void main(){vec3 d=normalize(vo+re*q.x*ta.x+ob*q.y*ta.y);vec3 c=raum(d);float t=-au.y/d.y;
 if(d.y<0.){vec3 w=au+d*t;vec2 p=w.xz-vec2(0.,-.35);float r=length(p),aa=t*.0016+.0022;
  if(r<7.4){vec3 n=normalize(vec3((vn(w.xz*42.)-.5)*.10,1.,(vn(w.zx*42.+9.)-.5)*.10));float fa=fbm(w.xz*1.7)*.5+.25*vn(w.xz*70.);
   vec3 samt=mix(vec3(.115,.050,.165),vec3(.235,.120,.315),fa);float sp=exp(-r*r*.045);
   vec3 li=vec3(.52,.44,.56)*(.25+1.05*sp)+kerzen(w,n)*1.25+portal(w,n)*1.5;c=samt*li*1.25;
   float g=max(max(linie(r-6.95,.030),linie(r-6.70,.010)),max(linie(r-4.65,.012),linie(r-4.52,.006)));
   float e=max(linie(r-3.10,.010),0.);if(r<3.1)e=max(e,linie(bluete(p),.007)*.75);float w1=atan(p.y,p.x);float st=abs(fract(w1/6.2831853*46.)-.5)/46.*6.28*r;if(r>4.65&&r<4.95)e=max(e,smoothstep(.022,.006,st)*.9);
   g=max(g,e*.62);float fl=.55+.45*sin(w1*3.+r*2.-T*.35)+.35*vn(w.xz*30.+T*.2);vec3 gold=vec3(1.,.74,.40)*(li*.72+.10)*(.55+.65*fl);c=mix(c,gold,clamp(g,0.,1.)*.82);
   vec3 rf=reflect(d,vec3(0.,1.,0.));float s=(po.z-w.z)/rf.z;if(s>0.){vec2 z=(w+rf*s-po).xy/vec2(1.62,2.16);float l=length(z);c+=pf*pl*(exp(-l*1.5)*.34)*(.6+.8*vn(w.xz*vec2(9.,3.)));}
   for(int i=0;i<4;i++){vec3 k=kz[i].xyz-w;float l=length(k.xz);c*=1.-.55*smoothstep(.34,.12,l);}
   c*=mix(1.,.30,smoothstep(5.,7.4,r));}
  else{float ra=smoothstep(7.62,7.40,r);c=mix(raum(vec3(d.x,0.,d.z))*mix(1.,.30,smoothstep(0.,.34,-d.y))*(1.-.35*smoothstep(0.,.05,-d.y))+portal(w,vec3(0.,1.,0.))*vec3(.16,.10,.20),vec3(.62,.42,.20)*(.3+kerzen(w,vec3(0.,1.,0.))+portal(w,vec3(0.,1.,0.))),ra);}
 }
 c*=hell;vec2 z=q*vec2(.62,.70);c*=1.-.42*dot(z,z);c+=(h2(gl_FragCoord.xy+fract(T)*61.)-.5)/220.;o=vec4(max(c,0.),1.);}`);
  geo.voll = netz([-1, -1, 3, -1, -1, 3], [2]);
  // Karte
  P.karte = programm(`layout(location=0)in vec3 p;layout(location=1)in vec3 n;layout(location=2)in float art;uniform mat4 vp;uniform vec3 ort;uniform vec4 q;uniform float bg,gr;out vec3 w,N;out vec2 u;flat out float A;
vec3 dreh(vec4 q,vec3 p){return p+2.*cross(q.xyz,cross(q.xyz,p)+q.w*p);}
void main(){vec3 x=p*vec3(${(KB / 2).toFixed(5)},${(KH / 2).toFixed(5)},1.);float k=p.y;x.z+=bg*(1.-k*k);vec3 m=n;m.y+=2.*bg*k/${(KH / 2).toFixed(4)}*n.z;w=ort+dreh(q,x*gr);N=dreh(q,normalize(m));u=p.xy*.5+.5;A=art;gl_Position=vp*vec4(w,1.);}`,
  `in vec3 w,N;in vec2 u;flat in float A;out vec4 o;uniform sampler2D tx;uniform vec3 au;uniform float hell,glut,schatt,alpha,sch2;uniform vec3 gf;${LICHT}
float eck(vec2 p){vec2 b=vec2(${(KB / 2).toFixed(4)},${(KH / 2).toFixed(4)})-.048;vec2 d=abs((p-.5)*vec2(${KB.toFixed(4)},${KH.toFixed(4)}))-b;return length(max(d,0.))-.048;}
void main(){float e=eck(u),aa=fwidth(e);float a=A>1.5?1.:smoothstep(aa,-aa,e);if(a<.4)discard;vec3 n=normalize(gl_FrontFacing?N:-N),V=normalize(au-w);
 vec3 li=vec3(.60,.56,.68)*(.42+.58*max(dot(n,normalize(vec3(.1,1.,.45))),0.))+kerzen(w,n)*.85+portal(w,n)*1.2;vec3 c;
 if(A>1.5){c=vec3(1.,.76,.42)*(li*.8+.25*pow(max(dot(n,V),0.),2.));}
 else if(A>.5){vec3 t=texture(tx,vec2(u.x,1.-u.y)).rgb;float l=dot(t,vec3(.3,.5,.2)),folie=smoothstep(.20,.62,l);vec3 R=reflect(-V,n);float s=pow(max(dot(R,normalize(vec3(-.25,.85,.35))),0.),18.),z=u.x*1.1+u.y*1.7+dot(R,vec3(1.6,.4,1.2))+T*.05;vec3 ir=.5+.5*cos(6.2831*(z+vec3(0.,.33,.67)));
  c=t*li*1.55+s*vec3(.55,.60,.80)*.42;c+=folie*(.16+.8*s)*mix(vec3(1.,.86,.6),ir,.45)*li;float r=smoothstep(-.050,-.034,e)*smoothstep(-.020,-.034,e);c=mix(c,vec3(1.,.78,.46)*(li*.95+s),r*.9);
  c*=1.-.58*schatt*smoothstep(sch2-.17,sch2,u.x)*step(u.x,sch2+.02);}
 else{float z=length((u-vec2(.5,.52))*vec2(1.,1.7778));float g=max(smoothstep(.012,.004,abs(fract(z*9.)-.5)/9.)*step(z,.50)*.6,smoothstep(-.050,-.040,e)*smoothstep(-.026,-.036,e));c=mix(vec3(.93,.89,.82),vec3(.80,.60,.30),g)*li*1.35;}
 c+=gf*glut*(.045+1.0*smoothstep(-.085,0.,e));c*=hell;o=vec4(c*a*alpha,a*alpha);}`);
  { const D = [], I = [], NX = 6, NY = 14; for (const [z, art] of [[DICK / 2, 1], [-DICK / 2, 0]]) { const o = D.length / 7; for (let y = 0; y <= NY; y++) for (let x = 0; x <= NX; x++) D.push(x / NX * 2 - 1, y / NY * 2 - 1, z, 0, 0, art ? 1 : -1, art); for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) { const a = o + y * (NX + 1) + x, b = a + 1, c = a + NX + 1, d = c + 1; art ? I.push(a, b, c, b, d, c) : I.push(a, c, b, b, c, d); } }
    // vergoldete Schnittkante
    const rx = .048 / (KB / 2), ry = .048 / (KH / 2), R = []; [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([sx, sy], k) => { for (let i = 0; i <= 4; i++) { const w = (k + i / 4) * Math.PI / 2; R.push([sx * (1 - rx) + Math.cos(w) * rx, sy * (1 - ry) + Math.sin(w) * ry, Math.cos(w), Math.sin(w)]); } if (k % 2) for (let i = 1; i < 13; i++) R.push([sx, sy * (1 - ry) * (1 - i / 6.5), sx, 0]); });
    const o = D.length / 7; R.forEach(([x, y, nx, ny]) => { D.push(x, y, DICK / 2, nx, ny, 0, 2, x, y, -DICK / 2, nx, ny, 0, 2); }); R.forEach((_, i) => { const a = o + i * 2, b = o + ((i + 1) % R.length) * 2; I.push(a, a + 1, b, b, a + 1, b + 1); }); geo.karte = netz(D, [3, 3, 1], I); }
  // Schatten der Karten auf dem Tisch
  P.schatten = programm(`layout(location=0)in vec2 p;uniform mat4 vp;uniform vec3 ort;uniform vec4 q;uniform float ho;out vec2 u;vec3 dreh(vec4 q,vec3 p){return p+2.*cross(q.xyz,cross(q.xyz,p)+q.w*p);}void main(){float r=.10+ho*.5;vec2 h=vec2(${(KB / 2).toFixed(4)},${(KH / 2).toFixed(4)})+r*2.;u=p*h;vec3 w=ort+dreh(q,vec3(p*h,0.));gl_Position=vp*vec4(w.x+ho*.18,.004,w.z+ho*.22,1.);}`, `in vec2 u;out vec4 o;uniform float ho,st;void main(){float r=.10+ho*.5;vec2 d=abs(u)-vec2(${(KB / 2).toFixed(4)},${(KH / 2).toFixed(4)})+r*.5;float l=length(max(d,0.));o=vec4(0.,0.,0.,st*.62*smoothstep(r*2.2,0.,l)/(1.+ho*1.6));}`);
  geo.quad = netz([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1], [2]);
  // Kerzen: Wachs und Flamme
  P.wachs = programm(`layout(location=0)in vec3 p;layout(location=1)in vec3 n;uniform mat4 vp;uniform vec4 k;out vec3 w,N;out float y;void main(){w=k.xyz+vec3(p.x*.17,p.y*k.w,p.z*.17);N=n;y=p.y;gl_Position=vp*vec4(w,1.);}`, `in vec3 w,N;in float y;out vec4 o;uniform float hell;${LICHT}void main(){vec3 n=normalize(N);float g=pow(y,3.);vec3 c=vec3(.93,.84,.72)*(vec3(.30,.25,.33)+kerzen(w,n)*.6+portal(w,n))+vec3(1.,.50,.18)*g*(.85+.1*sin(T*6.+w.x*9.));o=vec4(c*hell,1.);}`);
  { const D = [], I = [], S = 28, ri = [[1.02, 0, 1, 0], [1, .04, 1, 0], [.97, .94, 1, 0], [.90, 1, .5, .8], [.62, .985, 0, 1], [0, .93, 0, 1]]; ri.forEach(([r, y, nr, ny]) => { for (let i = 0; i <= S; i++) { const a = i / S * TAU; D.push(Math.cos(a) * r, y, Math.sin(a) * r, Math.cos(a) * nr, ny, Math.sin(a) * nr); } }); for (let j = 0; j < ri.length - 1; j++) for (let i = 0; i < S; i++) { const a = j * (S + 1) + i, b = a + S + 1; I.push(a, b, a + 1, a + 1, b, b + 1); } geo.wachs = netz(D, [3, 3], I); }
  P.flamme = programm(`layout(location=0)in vec2 p;uniform mat4 vp;uniform vec3 re,ob;uniform vec4 k;uniform float gr;out vec2 u;void main(){u=p;vec3 w=k.xyz+vec3(0.,k.w+.13,0.)+(re*p.x+ob*p.y)*gr;gl_Position=vp*vec4(w,1.);}`, `in vec2 u;out vec4 o;uniform float T,ph,gr,hell;${RAUSCH}void main(){vec2 p=u*gr/.19;float f=.90+.10*sin(T*7.+ph)*sin(T*4.3+ph);p.x+=(vn(vec2(ph,p.y*1.4-T*2.6))-.5)*.30*max(p.y+.7,0.);float y=(p.y+.78)/1.75;float b=.36*pow(max(y,0.),.45)*(1.-smoothstep(.15,1.,y));float a=smoothstep(b,b*.35,abs(p.x))*step(0.,y);vec3 c=mix(vec3(1.,.42,.08),vec3(1.,.90,.62),smoothstep(b,0.,abs(p.x)*1.4))*a*1.5*f;c+=vec3(.15,.28,1.)*.5*a*smoothstep(.22,0.,y);float r=length(u)*gr;c+=vec3(1.,.55,.22)*(.42*exp(-r*3.4)+.30*exp(-r*r*2.2))*f*smoothstep(1.,.55,length(u));o=vec4(c*hell,0.);}`);
  // Portal: Ringe wie auf dem Kartenrücken, dann reißt die Mitte auf (Alpha 0 = Blick in die Welt dahinter)
  P.portal = programm(`layout(location=0)in vec2 p;uniform mat4 vp;uniform vec3 po;uniform vec2 ab;out vec2 u;void main(){u=p*3.4;gl_Position=vp*vec4(po+vec3(u*ab,0.),1.);}`, `in vec2 u;out vec4 o;uniform float T,offen,sig,blitz,kraft;uniform vec3 c1,c2;${RAUSCH}
void main(){float r=length(u),w=atan(u.y,u.x);vec2 d=u/max(r,.001);float n=fbm(d*2.3+vec2(T*.55,-T*.4))*.65+.35*fbm(d*6.+vec2(-T*.9,T*.7));float zu=smoothstep(0.,.18,offen);float R=offen*(1.+(.26*(n-.5)+.03*sin(w*5.+T*2.6)))*step(.001,offen);
 float innen=smoothstep(R+.012,R-.022,r)*zu;vec3 c=vec3(0.);float ab=abs(r-R);float wi=w+T*.9+(1.35/(r+.35));vec2 s=vec2(cos(wi),sin(wi));float str=fbm(s*3.2+vec2(r*3.6-T*1.6,T*.3)),fein=pow(fbm(s*9.+vec2(r*7.-T*2.8,2.)),2.);
 float rand=exp(-ab*16.)*1.25+exp(-ab*5.)*.50;c+=mix(c2,c1,clamp(str*1.5,0.,1.))*rand*(.55+1.1*str)*zu*kraft;c+=mix(c1,vec3(1.,.97,.92),.7)*exp(-ab*60.)*(.5+n)*zu*1.15;
 float au=smoothstep(R-.02,R+.10,r);c+=(c1*pow(str,2.2)*2.0+mix(c1,c2,.6)*fein*1.5)*exp(-(r-R)*2.5)*au*zu*kraft;c+=mix(c1,c2,.35)*.22*exp(-max(r-R,0.)*1.5)*max(zu,sig*.7)*au*kraft;
 c+=mix(c1,c2,n)*innen*exp(-(R-r)*11.)*.42;float da=1.-smoothstep(.35,1.,offen)*.55;for(int i=0;i<6;i++){float q=.24+float(i)*.19,ri=(i%2==0?1.:-1.),z=fract(w/6.2831853*ri+.25+float(i)*.17+T*.03*ri);float l=exp(-abs(r-q-offen*.16)*70.)+.22*exp(-abs(r-q-offen*.16)*13.);float zg=smoothstep(sig*1.15,sig*1.15-.10,z);c+=mix(c1,vec3(1.,.9,.7),.45)*l*zg*sig*da*(.75+.35*sin(T*2.+q*20.))*(1.-innen);}
 float za=abs(fract(w/6.2831853*23.+T*.05)-.5);c+=c1*smoothstep(.10,.02,za)*exp(-abs(r-1.30-offen*.16)*34.)*sig*.9*da;c+=vec3(1.,.95,.86)*blitz*(exp(-r*r*5.)*1.6+exp(-r*2.2)*.55);c*=1.-smoothstep(2.5,3.35,r);float nah=exp(-max(R-r,0.)*8.);c*=mix(1.,mix(.30,1.,nah),innen);c=min(c,mix(vec3(1.),c1*1.25+.28,.75));o=vec4(c,innen*(1.-.88*nah));}`);
  // Funken
  P.funken = programm(`layout(location=0)in vec4 p;layout(location=1)in vec4 f;uniform mat4 vp;uniform float hp;out vec4 c;void main(){gl_Position=vp*vec4(p.xyz,1.);gl_PointSize=clamp(p.w*hp/max(gl_Position.w,.05),1.2,170.);c=f;}`, `in vec4 c;out vec4 o;void main(){vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q);if(r>1.)discard;o=vec4(c.rgb*c.a*(exp(-r*5.)*.75+exp(-r*34.)*1.5)*(1.-r),0.);}`);
  geo.funken = { vao: gl.createVertexArray(), b: gl.createBuffer(), d: new Float32Array(MAXF * 8) }; gl.bindVertexArray(geo.funken.vao); gl.bindBuffer(gl.ARRAY_BUFFER, geo.funken.b); gl.bufferData(gl.ARRAY_BUFFER, geo.funken.d.byteLength, gl.DYNAMIC_DRAW); for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); } gl.bindVertexArray(null);
  const bild = new Image(); bild.src = window.IMPULS_RUECKEN; await bild.decode(); const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bild); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); const ani = gl.getExtension('EXT_texture_filter_anisotropic'); if (ani) gl.texParameterf(gl.TEXTURE_2D, ani.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  await programmeFertig();
}

// ---------- Kamera ----------
const kam = { auge: [0, 6, 7], ziel: [0, .2, -.6], f: 1.4, vp: null, re: [1, 0, 0], ob: [0, 1, 0], vo: [0, 0, -1] };
function kamera() {
  const n = .05, w = 80, tx = B / H, f = kam.f, vo = v.norm(v.minus(kam.ziel, kam.auge)), re = v.norm(v.kreuz(vo, [0, 1, 0])), ob = v.kreuz(re, vo), e = kam.auge; Object.assign(kam, { vo, re, ob, tx: tx / f, ty: 1 / f });
  const a = (w + n) / (n - w), b = 2 * w * n / (n - w), X = re, Y = ob, Z = v.mal(vo, -1), px = f / tx, tX = -v.punkt(X, e), tY = -v.punkt(Y, e), tZ = -v.punkt(Z, e);
  kam.vp = new Float32Array([px * X[0], f * Y[0], a * Z[0], -Z[0], px * X[1], f * Y[1], a * Z[1], -Z[1], px * X[2], f * Y[2], a * Z[2], -Z[2], px * tX, f * tY, a * tZ + b, -tZ]);
}
const aufSchirm = (p) => { const m = kam.vp, w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; return [((m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w * .5 + .5) * B, (.5 - (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w * .5) * H, w]; };
const strahl = (x, y) => v.norm(v.plus(kam.vo, v.plus(v.mal(kam.re, (x / B * 2 - 1) * kam.tx), v.mal(kam.ob, (1 - y / H * 2) * kam.ty))));

// ---------- Fächer: je nach Bildschirm ein, zwei oder drei Bögen ----------
let plaetze = [], blickWahl = null;
function legen() {
  KERZEN = B / H > 1.05 ? K_BREIT : K_HOCH; const as = B / H, reihen = as > 1.05 ? 1 : as > .72 ? 2 : 3, R = reihen == 1 ? 7.0 : reihen == 2 ? 8 : 7.4, ab = 1.22, anz = Array.from({ length: reihen }, (_, r) => Math.ceil((N - r) / reihen)); plaetze = [];
  const breit = reihen == 1 ? klemm(as * 2.02, 2.6, 4.1) : reihen == 2 ? 2.75 : 1.72; let hb = 0;
  anz.forEach((n, r) => { const W = Math.asin(breit / R), z0 = (r - (reihen - 1) / 2) * ab + (reihen == 1 ? .55 : .20); for (let i = 0; i < n; i++) { const a = n < 2 ? 0 : misch(-W, W, i / (n - 1)); plaetze.push({ p: [Math.sin(a) * R, .02 + i * .019 + r * .06, z0 + R - Math.cos(a) * R - (reihen == 1 ? .75 : .1)], w: -a, r, i, n, strip: R * 2 * W / (n - 1) / KB }); } hb = breit + KB * (reihen == 1 ? 1.25 : .62); });
  const f = 1 / Math.tan(19 * Math.PI / 180), richt = v.norm(reihen == 1 ? [0, .74, .84] : [0, .93, .52]), ziel = reihen == 1 ? [0, 0, -.35] : [0, 0, reihen == 3 ? -.75 : -.5], dist = Math.max(hb * f / as, reihen == 1 ? 7.6 : 9.4); blickWahl = { auge: v.plus(ziel, v.mal(richt, dist)), ziel, f };
}
function groesse() { B = innerWidth; H = innerHeight; const kh = Math.min(H - (B < 641 ? 62 : 76) - (B < 641 ? 104 : 118), (B - 22) * 16 / 9, 1000); const flach = H < 520; document.documentElement.style.setProperty('--kh', Math.round(flach ? H - 24 : kh) + 'px'); document.documentElement.style.setProperty('--ky', (mitteY = flach ? H / 2 : (B < 641 ? 62 : 72) + kh / 2) + 'px'); if (!einfach) { dpr = Math.min(devicePixelRatio || 1, B < 800 ? 2 : 1.75) * guete; tisch.width = Math.round(B * dpr); tisch.height = Math.round(H * dpr); } legen(); if (phase == 'wahl') { kamZiel = blickWahl; } }

// ---------- Karten auf dem Tisch ----------
const K = Array.from({ length: N }, (_, i) => ({ i, nr: 0, platz: i, p: [0, 7 + i * .1, 0], q: qLage(0, FLACH, 0), b: 0, g: 1, glut: 0, hebe: 0, zug: [0, 0, 0], schatt: 0, dunkel: 0 }));
let phase = 'laden', t0 = 0, uhr = 0, T = 0, guete = 1, tempo = 1, kurz = false, S1 = [], S2 = [], halb = [], aktiv = -1, gezogen = null, zeiger = null, kamZiel = null, reise = 0, sichtTisch = true;
const phaseSetzen = (p) => { phase = p; spiel.dataset.phase = p; t0 = uhr; };
const sage = (s) => { if (satz.textContent == s) return; satz.classList.add('weg'); setTimeout(() => { satz.textContent = s; satz.classList.remove('weg'); }, 300); };

function neueRunde(wieder) {
  // Alle Karten bekommen durch echten Zufall eine neue Nummer und einen neuen Platz. Ab jetzt steht fest, welche Karte wo liegt.
  const nr = gemischt(N), pl = gemischt(N); K.forEach((k, i) => { k.nr = nr[i]; k.platz = pl[i]; k.zug = [0, 0, 0]; k.weg = 0; }); kurz = wieder;
  const riffeln = (alt) => { const l = [], r = [], neu = []; alt.forEach((k, i) => (i < N / 2 ? l : r).push(k)); const L = [...l], RR = [...r]; while (L.length || RR.length) { const n = 1 + (Math.random() < .3); const x = neu.length % 2 ? RR : L; for (let i = 0; i < n && x.length; i++) neu.push(x.shift()); if (!L.length) neu.push(...RR.splice(0)); if (!RR.length) neu.push(...L.splice(0)); } return { neu, l, r }; };
  const s0 = [...K].sort((a, b) => a.p[1] - b.p[1]).map((k) => k.i), a = riffeln(s0), b = riffeln(a.neu); S1 = [s0, a.neu, b.neu]; halb = [a, b];
  aktiv = -1; gezogen = null; zeiger = null; if (!einfach) legen(); phaseSetzen('mischen'); sage(TEXTE.mischen); film.pause(); botschaft.classList.remove('offen'); grossTaste.setAttribute('aria-expanded', false); tastatur();
  if (RUHIG || einfach) { t0 = uhr - 99; if (einfach) setTimeout(waehlen, 600); }
}
function waehlen() { phaseSetzen('wahl'); sage(TEXTE.wahl); hinweis.textContent = matchMedia('(hover: hover)').matches ? TEXTE.tippMaus : TEXTE.tippFinger; kamZiel = blickWahl; tastatur(); }

const liegend = (k, y) => ({ p: [0, y, .1], q: qLage(0, FLACH, 0), b: 0 });
function riffelPose(k, r, t) { // t 0…1: teilen, ineinander fallen lassen, zusammenschieben
  const h = halb[r], links = h.l.includes(k.i), rang = (links ? h.l : h.r).indexOf(k.i), s = links ? -1 : 1, ziel = S1[r + 1].indexOf(k.i), fall = .30 + .42 * ziel / N, a = weich(0, .24, t), b = weich(fall, fall + .10, t), c = weich(.80, .97, t), y = misch(S1[r].indexOf(k.i) * DICK * 1.15, rang * DICK * 1.15, a);
  const x = s * (.80 * a - .42 * b - .38 * c), hoch = a * (1 - b) * (.34 + rang * .012), br = weich(.72, .82, t) * (1 - weich(.86, .98, t));
  return { p: [x, misch(y + hoch, ziel * DICK * 1.15, b) + br * .30, .1], q: qMal(qLage(s * -.10 * a * (1 - c), FLACH, 0), qAchse(0, 1, 0, s * -.42 * a * (1 - b))), b: a * (1 - b) * .16 + br * .26 };
}
function wirbelPose(k, t) { // Karten steigen auf und kreisen wie in einem Wirbel über dem Tisch
  const j = S1[2].indexOf(k.i), f = j / N, w = f * TAU * 2 + t * 3.1 + 1.4 * t * t * .35, auf = weich(0, .75, t - f * .25), schm = B < H ? .62 : 1, r = (1.15 + 1.35 * Math.sin(Math.PI * f) + .25 * Math.sin(t * 2 + f * 9)) * schm * auf, y = misch(j * DICK, .5 + f * (B < H ? 2.6 : 2.0) + .18 * Math.sin(t * 2.6 + f * 12), auf);
  return { p: [Math.sin(w) * r, y, Math.cos(w) * r - .2], q: qMisch(qLage(0, FLACH, 0), qMal(qLage(w, -.35 - .25 * Math.sin(t * 2 + f * 7), 0), qAchse(0, 0, 1, .5 * Math.sin(w + t))), auf), b: .10 * auf };
}
function faecherPose(k) { const s = plaetze[k.platz], h = k.hebe, atem = .012 * Math.sin(T * 1.3 + s.i * .45), vor = [Math.sin(-s.w), 0, -Math.cos(-s.w)], n = B < H ? .34 : .40; return { p: [s.p[0] + vor[0] * h * n + k.zug[0], s.p[1] + atem + h * .34 + k.zug[1], s.p[2] + vor[2] * h * n + k.zug[2]], q: qMal(qLage(s.w * (1 - h * .5), FLACH + .045 + h * .30, 0), qAchse(0, 1, 0, .034 * (1 - h))), b: .012 + h * .035 }; }

function kartenBewegen(dt) {
  const t = (uhr - t0) * (phase == 'mischen' ? 1 : 1), folge = (z, k, st) => { const a = 1 - Math.exp(-dt * st); k.p = v.misch(k.p, z.p, a); k.q = qMisch(k.q, z.q, a); k.b = misch(k.b, z.b, a); k.g = misch(k.g, z.g ?? 1, a); };
  if (phase == 'mischen') {
    const A = kurz ? .75 : 1.0, r1 = 1.25, r2 = kurz ? 0 : 1.15, W0 = A + r1 + r2, W1 = W0 + (kurz ? 1.7 : 2.35), E = W1 + 1.25;
    kamZiel = { auge: v.misch(blickWahl.auge, [0, B < H ? 7.2 : 4.6, B < H ? 10.6 : 7.8], .75 * (1 - weich(W1 - .3, W1 + .7, t))), ziel: v.misch(blickWahl.ziel, [0, .95, -.3], .85 * weich(W0 - .3, W0 + .5, t) * (1 - weich(W1 - .2, W1 + .7, t))), f: blickWahl.f };
    for (const k of K) { const s0 = S1[0].indexOf(k.i); let z, st = 16; k.hebe = 0; k.schatt = 0;
      if (t < A) { const e = weich(s0 * .018, s0 * .018 + .55, t); z = kurz ? liegend(k, s0 * DICK * 1.15) : liegend(k, misch(6 + s0 * .16, s0 * DICK * 1.15, e * e)); if (!kurz) st = 40; else st = 9; }
      else if (t < A + r1) z = riffelPose(k, 0, (t - A) / r1); else if (t < W0) z = riffelPose(k, 1, (t - A - r1) / r2);
      else if (t < W1 + plaetze[k.platz].i * .032 * 23 / plaetze[k.platz].n) { if (kurz) S1[2] = S1[1]; z = wirbelPose(k, t - W0); st = 9; if (!(uhr % .1 > dt) || Math.random() < .10) funke(k.p, [zufall(-.2, .2), zufall(-.1, .3), zufall(-.2, .2)], [1, .78, .42], zufall(.02, .05), zufall(.5, 1.1)); }
      else { z = faecherPose(k); st = 8.5; k.schatt = weich(0, .5, t - W1 - .5); } folge(z, k, st); }
    if (t > E) waehlen(); return;
  }
  if (phase == 'wahl') { for (const k of K) { const an = k.i == aktiv ? 1 : 0; k.hebe += (an - k.hebe) * (1 - Math.exp(-dt * 13)); k.glut += ((an ? .55 : 0) - k.glut) * (1 - Math.exp(-dt * 10)); k.schatt = 1; if (!(zeiger && zeiger.zieht && an)) k.zug = v.mal(k.zug, Math.exp(-dt * 11)); folge(faecherPose(k), k, zeiger && zeiger.zieht && an ? 30 : 15); } return; }
  if (phase == 'reise') { reiseSchritt(dt, folge); return; }
}

// ---------- Die Reise: Karte fliegt nach hinten, Portal reißt auf, wir tauchen ein ----------
let portal = { offen: 0, sig: 0, blitz: 0, kraft: 1 }, held = null, flug = 0, gelandet = false, nachladen = null;
function weltLaden(d) { const hoch = innerWidth / innerHeight < 1 ? 'hoch' : 'quer', n = String(d.nr).padStart(2, '0'), basis = `${PFAD}welten/welt-${n}-${hoch}`; if (nachladen == basis) return; nachladen = basis; film.classList.remove('da'); poster.src = basis + '.webp'; film.src = basis + '.mp4'; film.load(); vorneBild.src = `${PFAD}karten/karte-${n}.webp`; poster.onerror = () => { poster.removeAttribute('src'); }; film.oncanplay = () => film.classList.add('da'); }
function ziehen(k) {
  if (phase != 'wahl') return; const d = KARTEN[k.nr]; held = k; gezogen = d; aktiv = -1; weltLaden(d); film.play().catch(() => { }); spiel.style.setProperty('--farbe', d.farben[0]); portal = { offen: 0, sig: 0, blitz: 0, kraft: 1, c1: satt(d.farben[0]), c2: satt(d.farben[1]) }; flug = 0; gelandet = false; tempo = 1; phaseSetzen('reise'); tastatur(); brumm(18); musikVor(d);
  for (let i = 0; i < 60; i++) funke(v.plus(k.p, qDreh(k.q, [zufall(-.5, .5) * KB, zufall(-.5, .5) * KH, .05])), [zufall(-.6, .6), zufall(.3, 1.8), zufall(-.6, .6)], [1, .82, .48], zufall(.02, .06), zufall(.5, 1.2));
  if (RUHIG || einfach) { sichtTisch = false; welt.style.visibility = 'visible'; if (!einfach) tisch.style.opacity = 0; landen(true); }
}
function reiseSchritt(dt, folge) {
  const t = uhr - t0, hoch = B < H, c1 = portal.c1, c2 = portal.c2, po = PORTAL.ort;
  // Kamera: vom Tisch hoch zum Portal, dann hindurch
  const steh = { auge: [0, hoch ? 3.6 : 3.05, hoch ? 7.4 : 5.6], ziel: [0, hoch ? 2.35 : 2.35, -5], f: blickWahl.f }, tauch = weich(2.75, 4.05, t), kb = weich(.05, 1.35, t), z = { auge: v.misch(blickWahl.auge, steh.auge, kb), ziel: v.misch(blickWahl.ziel, steh.ziel, kb), f: misch(blickWahl.f, blickWahl.f * .92, tauch) };
  const e = tauch * tauch * (1.6 - .6 * tauch); z.auge = v.misch(z.auge, [0, po[1], po[2] + .12], e); z.ziel = v.misch(z.ziel, [0, po[1], po[2] - 4], weich(2.6, 3.5, t)); kamZiel = z;
  portal.sig = weich(.55, 1.75, t); portal.offen = t < 1.95 ? 0 : (1 - Math.exp(-(t - 1.95) * 4.2) * Math.cos((t - 1.95) * 6)) * 1.0 * weich(1.95, 2.05, t); portal.blitz = Math.exp(-Math.pow((t - 2.0) * 5.2, 2)) * 1.25 + .22 * Math.exp(-Math.pow((t - 2.55) * 5, 2)); portal.kraft = 1 + .5 * Math.exp(-Math.max(0, t - 1.95) * 2.2);
  if (t > 1.9 && welt.style.visibility != 'visible') { welt.style.visibility = 'visible'; if (film.readyState > 2) film.play().catch(() => { }); } welt.style.transform = `scale(${misch(hoch ? .92 : .84, 1.12, weich(2.7, 3.55, t)) - .12 * weich(3.5, 5.2, t)})`;
  // Karten: die gezogene steigt auf und schießt ins Portal, die anderen sinken zurück
  for (const k of K) { k.schatt = 1; if (k != held) { const s = plaetze[k.platz], p = faecherPose(k); k.hebe *= .9; k.glut *= .9; k.dunkel = weich(0, 1, t); p.p[1] = Math.max(.02, p.p[1] - .02); if (t > 1.95 && t < 3) p.p[1] += .16 * Math.exp(-(t - 1.95) * 3) * Math.abs(Math.sin((t - 1.95) * 14 + s.i)); folge(p, k, 8); continue; }
    const vorn = v.plus(kam.auge, v.plus(v.mal(kam.vo, hoch ? 5.2 : 4.5), v.mal(kam.ob, -.18))), blickQ = (() => { const zz = v.mal(kam.vo, -1); return qMal(qAchse(0, 1, 0, Math.atan2(zz[0], zz[2])), qAchse(1, 0, 0, -Math.asin(klemm(zz[1], -1, 1)))); })();
    k.schatt = 0; k.weg = 0; if (t < 1.35) { folge({ p: v.plus(vorn, [0, .06 * Math.sin(t * 5), 0]), q: qMal(blickQ, qAchse(0, 1, 0, .42 * Math.sin(t * 2.6))), b: .03 }, k, 7 + 4 * t); k.glut = misch(k.glut, .35 + .25 * Math.sin(t * 7), .1); k.start = { p: k.p, q: k.q }; }
    else { const s = klemm((t - 1.35) / 1.15), a = Math.pow(s, 1.9), ziel = [0, po[1], -19], p = v.misch(k.start.p, ziel, a); p[1] += Math.sin(Math.PI * Math.min(1, s * 1.1)) * .55 * (1 - s); k.p = p; k.q = qMal(qMisch(k.start.q, [0, 0, 0, 1], weich(0, .3, s)), qAchse(0, 1, 0, s * s * TAU * 2)); k.b = .02; k.glut = .3 + s * .45; k.weg = weich(.80, 1, s); k.g = 1; if (s < .8) for (let i = 0; i < 3; i++) funke(v.plus(k.p, [zufall(-.4, .4), zufall(-.8, .8), .1]), [zufall(-.3, .3), zufall(-.3, .3), zufall(.4, 1.6)], Math.random() < .6 ? c1 : [1, .9, .7], zufall(.02, .07), zufall(.4, .9)); } }
  // Funken am Portal
  const n = t > 1.9 && t < 3.9 ? 7 : t > .6 ? 2 : 0; for (let i = 0; i < n; i++) { const w = zufall(0, TAU), r = Math.max(.35, portal.offen) * zufall(.98, 1.08), x = Math.cos(w), y = Math.sin(w), s = zufall(1.2, 3); funke([x * r * PORTAL.a, po[1] + y * r * PORTAL.b, po[2] + .05], [-y * s + x * zufall(0, .8), x * s + y * zufall(0, .8), zufall(0, t > 1.9 ? 2.6 : .4)], Math.random() < .55 ? c1 : Math.random() < .5 ? c2 : [1, .95, .85], zufall(.03, .09), zufall(.4, 1.1), 1.2); }
  if (t > 1.95 && !portal.knall) { portal.knall = 1; brumm([30, 40, 60]); for (let i = 0; i < 150; i++) { const w = zufall(0, TAU), s = zufall(1, 6); funke([0, po[1], po[2] + .1], [Math.cos(w) * s, Math.sin(w) * s * 1.2, zufall(0, 5)], Math.random() < .5 ? c1 : [1, .92, .78], zufall(.03, .11), zufall(.6, 1.5), 1.6); } }
  if (t > 4.0) sichtTisch = false;
  if (t > 3.55) { flug += dt; flugSchritt(); }
}
// Karte kommt aus der Tiefe der Welt angeflogen: klein, sich drehend, immer größer, deckt kurz alles zu und legt sich zum Lesen hin
const FLUG = 3.7;
function flugSchritt() {
  $('.buehne').style.visibility = 'visible'; const k = klemm(flug / FLUG), s = gezogen.nr % 2 ? 1 : -1, a = 1 - weich(.12, .80, k), kw = karteEl.offsetHeight * .5625 || 300, voll = Math.min(1.9, Math.max(B / kw, H / (kw * 16 / 9)) * 1.02), gross = Math.max(1.12, Math.min(voll, 1.5));
  let g = .035 * Math.pow(gross / .035, Math.pow(k, .92)); if (flug > FLUG) { const u = flug - FLUG; g = 1 + (gross - 1) * Math.exp(-u * 4.6) * Math.cos(u * 5.2); }
  const x = s * B * (.27 * a * weich(0, .35, k) + .07 * Math.sin(k * 7) * (1 - k)), y = -H * .20 * a * weich(0, .4, k) + 14 * Math.sin(flug * 1.7) * (1 - k), dreh = s * 360 * 3.5 * Math.pow(1 - k, 1.7) + (k < 1 ? 0 : 3 * Math.exp(-(flug - FLUG) * 3) * Math.sin((flug - FLUG) * 9)), nick = 16 * Math.sin(flug * 1.9) * (1 - weich(.5, 1, k)), roll = -s * 13 * (1 - weich(.5, 1, k));
  karteEl.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) scale(${g.toFixed(4)}) rotateZ(${roll.toFixed(2)}deg)`; kern.style.transform = `rotateX(${nick.toFixed(2)}deg) rotateY(${dreh.toFixed(2)}deg)`;
  const c = Math.cos(dreh * Math.PI / 180); kern.style.setProperty('--hell', k < 1 ? (.60 + .44 * Math.abs(c)).toFixed(3) : 1); for (const q of glaenze) { q.style.setProperty('--gx', k < 1 ? (50 + 90 * Math.sin(dreh * Math.PI / 180)).toFixed(1) + '%' : (140 - 190 * weich(.15, 1.5, flug - FLUG)).toFixed(1) + '%'); q.style.setProperty('--go', k < 1 ? .9 : 1); }
  karteEl.style.opacity = klemm(flug * 5);
  // Lichtspur und Einschlag
  if (gl && k < 1) { const p = punktVor(B / 2 + x, mitteY + y, 6); for (let i = 0; i < 3; i++) funke(v.plus(p, [zufall(-.5, .5) * g, zufall(-.8, .8) * g, 0]), [zufall(-.4, .4), zufall(-.5, .3), 0], Math.random() < .6 ? portal.c1 : [1, .95, .85], zufall(.02, .06), zufall(.5, 1.2)); }
  if (flug > FLUG && !gelandet) landen(false);
  if (gelandet && flug > FLUG + 2.2) { karteEl.style.transform = kern.style.transform = ''; }
}
const punktVor = (x, y, d) => v.plus(kam.auge, v.mal(strahl(x, y), d));
function landen(sofort) {
  gelandet = true; const d = gezogen; brumm(35); if (sofort) { $('.buehne').style.visibility = 'visible'; karteEl.style.opacity = 1; karteEl.style.transform = kern.style.transform = ''; kern.style.setProperty('--hell', 1); flug = 99; film.classList.add('da'); if (RUHIG) film.pause(); }
  else if (gl) for (let i = 0; i < 170; i++) { const w = zufall(0, TAU), s = zufall(1, 5), p = punktVor(B / 2, mitteY, 6); funke(v.plus(p, [Math.cos(w) * .6, Math.sin(w) * 1.1, 0]), [Math.cos(w) * s, Math.sin(w) * s, 0], Math.random() < .5 ? portal.c1 : Math.random() < .5 ? portal.c2 : [1, .95, .85], zufall(.03, .10), zufall(.7, 1.8), 1.4); }
  botschaft.innerHTML = ''; const e = (t, s, c) => { const x = document.createElement(t); x.textContent = s; if (c) x.className = c; botschaft.append(x); }; e('h2', d.thema); e('p', d.text); e('p', 'Dein Begleiter: ' + d.produkt); e('p', '„' + d.impuls + '“', 'impuls'); e('p', '', ''); botschaft.lastChild.innerHTML = '<small>© Tamegger Maria. Dient dem Wohlbefinden und ersetzt keinen Arztbesuch.</small>';
  phase = 'lesen'; spiel.dataset.phase = 'lesen'; document.title = d.thema + ' · Deine Impulskarte'; tastatur();
}
function zurueck() { // Welt schließt sich, Karten kommen zurück
  if (phase != 'lesen') return; document.title = 'Deine Impulskarte ziehen · Schule für Lebensmentoren'; musikAus(); botschaft.classList.remove('offen'); const an = karteEl.animate([{ transform: 'none', opacity: 1 }, { transform: 'scale(1.06)', opacity: 1, offset: .25 }, { transform: 'scale(.03) rotateZ(35deg)', opacity: 0 }], { duration: RUHIG ? 1 : 750, easing: 'cubic-bezier(.6,0,.8,.3)' }); spiel.dataset.phase = 'reise';
  an.onfinish = () => { $('.buehne').style.visibility = 'hidden'; karteEl.style.opacity = 0; if (einfach) { welt.style.visibility = 'hidden'; nachladen = null; neueRunde(true); return; } tisch.style.opacity = 1; sichtTisch = true; rueck = 1; phase = 'heim'; const po = PORTAL.ort; kam.auge = [0, po[1], po[2] + .3]; kam.ziel = [0, po[1], po[2] - 4]; portal.offen = 1; portal.sig = 1; portal.kraft = .55; t0 = uhr; K.forEach((k) => { if (k == held) { k.p = [0, po[1], -16]; k.weg = 0; k.glut = 0; } k.dunkel = 0; }); if (RUHIG) { welt.style.visibility = 'hidden'; portal.sig = portal.offen = 0; neueRunde(true); } };
}
let rueck = 0;
function heimSchritt(dt) { const t = uhr - t0, po = PORTAL.ort; kamZiel = null; const a = weich(0, 1.5, t); kam.auge = v.misch([0, po[1], po[2] + .3], blickWahl.auge, a); kam.ziel = v.misch([0, po[1], po[2] - 4], blickWahl.ziel, weich(.3, 1.5, t)); kam.f = blickWahl.f; portal.offen = 1 - weich(.55, 1.25, t); portal.sig = 1 - weich(.8, 1.5, t); portal.blitz = .8 * Math.exp(-Math.pow((t - 1.2) * 6, 2)); const k = held, s = klemm((t - .1) / 1.1); k.p = v.misch([0, po[1], -12], [0, 1.2, 0], 1 - Math.pow(1 - s, 2)); k.q = qMal(qLage(0, FLACH * weich(.5, 1, s), 0), qAchse(0, 1, 0, (1 - s) * TAU)); k.b = 0; if (t > 1.3) { welt.style.visibility = 'hidden'; nachladen = null; film.removeAttribute('src'); film.load(); } if (t > 1.5) { rueck = 0; portal.offen = portal.sig = 0; neueRunde(true); } }

// ---------- Funken ----------
const MAXF = 700, F = []; const funke = (p, w, c, s, l, brems = .6) => { if (F.length < MAXF - 90) F.push({ p: [...p], w, c, s, l, l0: l, brems }); };
const staub = Array.from({ length: 80 }, () => ({ p: [zufall(-6, 6), zufall(.1, 5), zufall(-6, 4)], s: zufall(.012, .040), f: zufall(0, 9) }));
function funkenMalen(dt, mitStaub) {
  const D = geo.funken.d; let n = 0; const setze = (p, s, c, a) => { const o = n++ * 8; D[o] = p[0]; D[o + 1] = p[1]; D[o + 2] = p[2]; D[o + 3] = s; D[o + 4] = c[0]; D[o + 5] = c[1]; D[o + 6] = c[2]; D[o + 7] = a; };
  for (let i = F.length - 1; i >= 0; i--) { const f = F[i]; f.l -= dt; if (f.l <= 0) { F[i] = F[F.length - 1]; F.pop(); continue; } const b = Math.exp(-dt * f.brems); f.w = [f.w[0] * b, f.w[1] * b - dt * .5, f.w[2] * b]; f.p = v.plus(f.p, v.mal(f.w, dt)); setze(f.p, f.s, f.c, Math.min(1, f.l / f.l0 * 1.6) * (.75 + .25 * Math.sin(f.l * 40))); }
  if (mitStaub) for (const s of staub) setze([s.p[0] + .3 * Math.sin(T * .2 + s.f), s.p[1] + .25 * Math.sin(T * .27 + s.f * 2), s.p[2]], s.s, [1, .80, .50], .28 + .26 * Math.sin(T * 1.1 + s.f * 7));
  if (!n) return; gl.useProgram(P.funken.p); gl.uniformMatrix4fv(P.funken.u.vp, false, kam.vp); gl.uniform1f(P.funken.u.hp, tisch.height * kam.f * .5); gl.bindVertexArray(geo.funken.vao); gl.bindBuffer(gl.ARRAY_BUFFER, geo.funken.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, D, 0, n * 8); gl.blendFunc(gl.ONE, gl.ONE); gl.drawArrays(gl.POINTS, 0, n);
}

// ---------- Malen ----------
function licht(u) { gl.uniform1f(u.T, T); gl.uniform4fv(u.kz, KERZEN.flat()); gl.uniform3fv(u.pf, portal.c1 || [1, .8, .5]); gl.uniform1f(u.pl, portal.sig * .22 + portal.offen * .75 + portal.blitz * .9); gl.uniform3fv(u.po, PORTAL.ort); }
function malen(dt) {
  gl.viewport(0, 0, tisch.width, tisch.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
  if (sichtTisch) {
    const hell = phase == 'reise' ? 1 - .20 * weich(.2, 1.4, uhr - t0) : phase == 'heim' ? .80 + .20 * weich(.4, 1.5, uhr - t0) : klemm(T * .9); let p = P.raum; gl.useProgram(p.p); licht(p.u); gl.uniform3fv(p.u.au, kam.auge); gl.uniform3fv(p.u.re, kam.re); gl.uniform3fv(p.u.ob, kam.ob); gl.uniform3fv(p.u.vo, kam.vo); gl.uniform2f(p.u.ta, kam.tx, kam.ty); gl.uniform1f(p.u.hell, hell); gl.bindVertexArray(geo.voll.vao); gl.blendFunc(gl.ONE, gl.ZERO); gl.drawArrays(gl.TRIANGLES, 0, 3);
    // Kartenschatten
    p = P.schatten; gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.vp, false, kam.vp); gl.bindVertexArray(geo.quad.vao); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); for (const k of K) { if (k.weg > .5 || k.p[1] > 5 || Math.hypot(k.p[0], k.p[2]) > 7) continue; gl.uniform3fv(p.u.ort, k.p); gl.uniform4fv(p.u.q, k.q); gl.uniform1f(p.u.ho, klemm(k.p[1], 0, 3)); const im = phase == 'mischen' && k.p[1] < .5 ? .28 : .62; gl.uniform1f(p.u.st, im); gl.drawArrays(gl.TRIANGLES, 0, 6); }
    // Portal
    if (portal.sig > .001 || portal.offen > .001) { p = P.portal; gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.vp, false, kam.vp); gl.uniform3fv(p.u.po, PORTAL.ort); gl.uniform2f(p.u.ab, PORTAL.a, PORTAL.b); gl.uniform1f(p.u.T, T); for (const n of ['offen', 'sig', 'blitz', 'kraft']) gl.uniform1f(p.u[n], portal[n]); gl.uniform3fv(p.u.c1, portal.c1); gl.uniform3fv(p.u.c2, portal.c2); gl.bindVertexArray(geo.quad.vao); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); gl.drawArrays(gl.TRIANGLES, 0, 6); }
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    p = P.wachs; gl.useProgram(p.p); licht(p.u); gl.uniformMatrix4fv(p.u.vp, false, kam.vp); gl.uniform1f(p.u.hell, hell); gl.bindVertexArray(geo.wachs.vao); for (const k of KERZEN) { gl.uniform4fv(p.u.k, k); gl.drawElements(gl.TRIANGLES, geo.wachs.n, gl.UNSIGNED_SHORT, 0); }
    // Karten, von vorn nach hinten egal: Tiefe entscheidet
    p = P.karte; gl.useProgram(p.p); licht(p.u); gl.uniformMatrix4fv(p.u.vp, false, kam.vp); gl.uniform3fv(p.u.au, kam.auge); gl.uniform1i(p.u.tx, 0); gl.uniform3fv(p.u.gf, phase == 'reise' ? portal.c1 : [1, .80, .46]); gl.bindVertexArray(geo.karte.vao); const reihe = K.filter((k) => !(k.weg > .98)).sort((a, b) => abstand(b) - abstand(a));
    for (const k of reihe) { const s = plaetze[k.platz]; gl.uniform3fv(p.u.ort, k.p); gl.uniform4fv(p.u.q, k.q); gl.uniform1f(p.u.bg, k.b); gl.uniform1f(p.u.gr, k.g); gl.uniform1f(p.u.glut, k.glut); gl.uniform1f(p.u.hell, hell * (k == held && phase == 'reise' ? 1.35 : 1) * (1 - .25 * (phase == 'reise' && k != held ? 1 : 0))); gl.uniform1f(p.u.schatt, s.i < s.n - 1 ? k.schatt * (1 - klemm(k.hebe * 1.6)) : 0); gl.uniform1f(p.u.sch2, klemm(s.strip, .1, 1)); gl.uniform1f(p.u.alpha, 1 - (k.weg || 0)); gl.drawElements(gl.TRIANGLES, geo.karte.n, gl.UNSIGNED_SHORT, 0); }
    gl.depthMask(false); p = P.flamme; gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.vp, false, kam.vp); gl.uniform3fv(p.u.re, kam.re); gl.uniform3fv(p.u.ob, [0, 1, 0]); gl.uniform1f(p.u.T, T); gl.uniform1f(p.u.gr, 1.15); gl.uniform1f(p.u.hell, hell); gl.bindVertexArray(geo.quad.vao); gl.blendFunc(gl.ONE, gl.ONE); KERZEN.forEach((k, i) => { gl.uniform4fv(p.u.k, k); gl.uniform1f(p.u.ph, i * 2.4); gl.drawArrays(gl.TRIANGLES, 0, 6); });
  }
  gl.disable(gl.DEPTH_TEST); funkenMalen(dt, sichtTisch); gl.bindVertexArray(null);
}
const abstand = (k) => { const d = v.minus(k.p, kam.auge); return v.punkt(d, d); };

// ---------- Ablauf ----------
let letzte = 0, langsam = 0;
function schritt(jetzt) {
  requestAnimationFrame(schritt); const roh = Math.min(.05, (jetzt - letzte) / 1000 || .016); letzte = jetzt; const dt = roh * tempo; uhr += dt; T += roh; if (phase == 'laden' || document.hidden) return;
  // Auf langsamen Geräten die Auflösung senken
  langsam = misch(langsam, roh, .04); if (T > 2 && langsam > .030 && guete > .55) { guete *= .82; langsam = .016; groesse(); }
  if (phase == 'heim') heimSchritt(dt); else kartenBewegen(dt); if (phase == 'lesen' && flug < FLUG + 3) { flug += dt; flugSchritt(); } if (phase == 'lesen' && !sichtTisch) neigenSchritt(roh);
  if (kamZiel) { const a = 1 - Math.exp(-dt * (phase == 'reise' ? 9 : 5)); if (!kam.an) { Object.assign(kam, { auge: kamZiel.auge, ziel: kamZiel.ziel, f: kamZiel.f, an: 1 }); } kam.auge = v.misch(kam.auge, kamZiel.auge, a); kam.ziel = v.misch(kam.ziel, kamZiel.ziel, a); kam.f = misch(kam.f, kamZiel.f, a); }
  const merk = kam.auge; if (phase == 'wahl' || phase == 'mischen') { const mx = maus[0] / B - .5, my = maus[1] / H - .5; schwenk = v.misch(schwenk, [mx * .55 + .10 * Math.sin(T * .3), -my * .25, 0], .05); kam.auge = v.plus(merk, schwenk); } kamera(); if (sichtTisch || F.length) { malen(dt); leer = false; } else if (!leer) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); leer = true; } kam.auge = merk;
}
let leer = false, schwenk = [0, 0, 0]; const maus = [innerWidth / 2, innerHeight / 2], neig = { x: 0, y: 0, zx: 0, zy: 0 };
function neigenSchritt(dt) { if (flug < FLUG + 2.2 || RUHIG) return; const a = 1 - Math.exp(-dt * 6); neig.x = misch(neig.x, neig.zx, a); neig.y = misch(neig.y, neig.zy, a); if (Math.abs(neig.x) + Math.abs(neig.y) < .02 && !neig.zx && !neig.zy) { kern.style.transform = ''; return; } kern.style.transform = `rotateX(${(-neig.y * 9).toFixed(2)}deg) rotateY(${(neig.x * 13).toFixed(2)}deg)`; glaenze[0].style.setProperty('--gx', (50 + neig.x * 70).toFixed(1) + '%'); glaenze[0].style.setProperty('--go', Math.min(.7, Math.abs(neig.x) + Math.abs(neig.y)).toFixed(2)); }

// ---------- Ziehen mit Maus, Finger, Tastatur ----------
const imViereck = (E, x, y) => { const vz = Math.sign((E[1][0] - E[0][0]) * (E[2][1] - E[0][1]) - (E[1][1] - E[0][1]) * (E[2][0] - E[0][0])); return E.every((a, i) => { const b = E[(i + 1) % 4]; return ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) * vz >= 0; }); };
const eckenVon = (p, q) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => aufSchirm(v.plus(p, qDreh(q, [a * KB / 2, b * KH / 2, 0]))));
function treffer(x, y) { // Karte unter dem Zeiger, gemessen am Ruheplatz: so springt die Auswahl nicht, wenn eine Karte hochkommt
  const ruhe = K.map((k) => { const h = k.hebe, z = k.zug; k.hebe = 0; k.zug = [0, 0, 0]; const f = faecherPose(k); k.hebe = h; k.zug = z; return { k, f }; }).sort((a, b) => plaetze[b.k.platz].p[1] - plaetze[a.k.platz].p[1]);
  for (const { k, f } of ruhe) if (imViereck(eckenVon(f.p, f.q), x, y)) return k;
  const a = K[aktiv]; return a && imViereck(eckenVon(a.p, a.q), x, y) ? a : null;
}
const zeige = (k, finger) => { const n = k ? k.i : -1; if (n == aktiv) return; aktiv = n; if (k) { weltVorladen(k); if (finger) brumm(6); for (let i = 0; i < 7; i++) funke(v.plus(k.p, [zufall(-.4, .4), .1, zufall(-.7, .7)]), [zufall(-.2, .2), zufall(.2, .8), zufall(-.2, .2)], [1, .82, .48], zufall(.015, .04), zufall(.4, .9)); } };
let vorTimer = 0; const weltVorladen = () => { }; // bewusst leer: erst beim Ziehen laden, damit nichts verraten und kein Datenvolumen verbraucht wird
const tischPunkt = (x, y, h) => { const d = strahl(x, y), t = (h - kam.auge[1]) / d[1]; return v.plus(kam.auge, v.mal(d, t)); };
tisch.addEventListener('pointerdown', (e) => { if (phase == 'mischen') { tempo = 3; return; } if (phase == 'reise') { tempo = 2.6; return; } if (phase != 'wahl') return; const k = treffer(e.clientX, e.clientY); if (!k) return; try { tisch.setPointerCapture(e.pointerId); } catch { } zeige(k, e.pointerType != 'mouse'); zeiger = { id: e.pointerId, x: e.clientX, y: e.clientY, weg: 0, zieht: false, k, finger: e.pointerType != 'mouse' }; e.preventDefault(); });
addEventListener('pointermove', (e) => { maus[0] = e.clientX; maus[1] = e.clientY; if (phase == 'lesen') { const q = karteEl.getBoundingClientRect(), x = (e.clientX - q.left - q.width / 2) / q.width, y = (e.clientY - q.top - q.height / 2) / q.height; const nah = Math.abs(x) < .75 && Math.abs(y) < .6; neig.zx = nah ? klemm(x, -.5, .5) : 0; neig.zy = nah ? klemm(y, -.5, .5) : 0; return; }
  if (phase != 'wahl') return; if (!zeiger) { if (e.pointerType == 'mouse') { const k = e.target == tisch ? treffer(e.clientX, e.clientY) : null; zeige(k); tisch.classList.toggle('greifen', !!k); } return; } if (e.pointerId != zeiger.id) return;
  const dx = e.clientX - zeiger.x, dy = e.clientY - zeiger.y, z = zeiger; z.weg = Math.max(z.weg, Math.hypot(dx, dy));
  if (!z.zieht) { if (Math.abs(dy) > 16 && Math.abs(dy) > Math.abs(dx) * .8 || !z.finger && z.weg > 8) { z.zieht = true; z.k = K[aktiv] || z.k; z.x0 = e.clientX; z.y0 = e.clientY; z.mitte = aufSchirm(z.k.p); z.h = z.k.p[1]; tisch.classList.add('ziehen'); } else if (z.finger) { const k = treffer(e.clientX, e.clientY); if (k) { zeige(k, true); z.k = k; } if (Math.abs(dx) > 24) { z.x = e.clientX; z.y = misch(z.y, e.clientY, .8); } return; } else return; }
  const d = v.minus(tischPunkt(z.mitte[0] + e.clientX - z.x0, z.mitte[1] + e.clientY - z.y0, z.h), tischPunkt(z.mitte[0], z.mitte[1], z.h)), l = Math.hypot(d[0], d[2]); z.l = l; z.k.zug = [d[0], Math.min(.22, l * .3), d[2]]; z.k.glut = .55 + Math.min(.8, l * .6); if (Math.random() < .5) funke(v.plus(z.k.p, [zufall(-.4, .4), 0, zufall(-.7, .7)]), [zufall(-.2, .2), zufall(-.1, .5), zufall(-.2, .2)], [1, .82, .48], zufall(.02, .05), zufall(.4, .9)); });
const los = (e, ab) => { if (!zeiger || e.pointerId != zeiger.id) return; const z = zeiger; zeiger = null; tisch.classList.remove('ziehen'); if (phase != 'wahl') return; if (ab) { zeige(null); return; } if (z.zieht ? z.l > .62 : z.weg < 12) ziehen(z.k); else if (z.finger && z.zieht) zeige(null); };
addEventListener('pointerup', (e) => los(e)); addEventListener('pointercancel', (e) => los(e, true)); tisch.addEventListener('contextmenu', (e) => e.preventDefault());
document.documentElement.addEventListener('pointerleave', () => { if (phase == 'wahl' && !zeiger) zeige(null); neig.zx = neig.zy = 0; });
// Unsichtbare Knöpfe: so können auch Tastatur und Vorleseprogramm ziehen
plaetzeKnoepfe(); function plaetzeKnoepfe() { for (let i = 0; i < N; i++) { const b = document.createElement('button'); b.type = 'button'; b.textContent = `Verdeckte Karte ${i + 1} von ${N}`; b.addEventListener('focus', () => { if (b.matches(':focus-visible') && phase == 'wahl') zeige(K.find((k) => k.platz == i)); }); b.addEventListener('click', () => { if (phase == 'wahl') ziehen(K.find((k) => k.platz == i)); }); wahlBox.append(b); } wahlBox.addEventListener('keydown', (e) => { const r = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!r) return; const L = [...wahlBox.children], i = L.indexOf(document.activeElement); L[(i + r + N) % N].focus(); e.preventDefault(); }); }
function tastatur() { for (const b of wahlBox.children) b.disabled = phase != 'wahl'; if (phase == 'lesen' && document.activeElement && document.activeElement != document.body) $('.nochmal').focus({ preventScroll: true }); }
$('.mischen').addEventListener('click', () => { if (phase == 'wahl') { tempo = 1; neueRunde(true); } }); $('.nochmal').addEventListener('click', () => { tempo = 1; zurueck(); });
const gross = (an) => { botschaft.classList.toggle('offen', an); grossTaste.setAttribute('aria-expanded', an); if (an) botschaft.focus({ preventScroll: true }); }; grossTaste.addEventListener('click', () => gross(!botschaft.classList.contains('offen'))); addEventListener('keydown', (e) => { if (e.key == 'Escape') gross(false); }); $('.welt').addEventListener('click', () => gross(false)); $('.buehne').addEventListener('click', () => gross(false));

// ---------- Musik (später): Dateiname in impulskarten-daten.js eintragen ----------
let ton = null; function musikVor(d) { musikAus(); if (!d.musik) return; ton = new Audio(`${PFAD}musik/${d.musik}`); ton.volume = 0; ton.play().then(() => { const t = ton; let l = 0; const iv = setInterval(() => { l += .04; if (t != ton || l >= .8) { clearInterval(iv); return; } t.volume = l; }, 80); }).catch(() => { }); } function musikAus() { if (ton) { const t = ton; ton = null; const iv = setInterval(() => { t.volume = Math.max(0, t.volume - .08); if (t.volume <= .01) { t.pause(); clearInterval(iv); } }, 60); } }

// ---------- Start ----------
addEventListener('resize', groesse); document.addEventListener('visibilitychange', () => { if (phase == 'lesen') document.hidden || RUHIG ? film.pause() : film.play().catch(() => { }); ton?.[document.hidden ? 'pause' : 'play'](); });
(async () => {
  try { if (PARAM.has('einfach')) throw new Error('einfach'); await Promise.race([grafik(), new Promise((_, nein) => setTimeout(() => nein(new Error('Grafik zu langsam')), 15000))]); } catch (e) { if (gl) console.warn(e); einfach = true; gl = null; spiel.classList.add('einfach'); }
  groesse(); if (!einfach) { kamZiel = blickWahl; tisch.addEventListener('webglcontextlost', () => location.reload()); requestAnimationFrame(schritt); } neueRunde(false);
  window.__impuls = { K, get phase() { return phase; }, ziehen: (nr) => ziehen(K.find((k) => KARTEN[k.nr].nr == nr)), zeit: (t) => { uhr += t; } };   // nur zum Prüfen
})();
})();
