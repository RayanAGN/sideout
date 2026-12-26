const oc=(h,s,l)=>{s/=100;l/=100;const f=n=>{const k=(n+h/30)%12,a=s*Math.min(l,1-l);return l-a*Math.max(-1,Math.min(k-3,9-k,1))};return[f(0),f(8),f(4)]};
const lin=c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4;
const lab=c=>{const[r,g,b]=c.map(lin);const L=Math.cbrt(.4122214708*r+.5363325363*g+.0514459*b),M=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b),S=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);return[.2104542553*L+.793617785*M-.0040720468*S,1.9779984951*L-2.428592205*M+.4505937099*S,.0259040371*L+.7827717662*M-.808675766*S]};
const mix=(c,p,bg)=>c.map((x,i)=>x*p+bg[i]*(1-p));const d=(a,b)=>100*Math.hypot(...a.map((x,i)=>x-b[i]));
const P=[[0,72],[214,70],[44,88],[140,55],[275,52],[22,85],[186,65],[330,62]];
const W=[1,1,1],D=[.09,.13,.19];
const views=p=>{const c=oc(p[0],p[1],45);return[lab(mix(c,.24,W)),lab(mix(c,.58,W)),lab(c),lab(mix(c,.24,D)),lab(mix(c,.58,D))]};
const dist=(p,q)=>{const a=views(p),b=views(q);return Math.min(d(a[0],b[0])*2.4,d(a[1],b[1])*1.5,d(a[2],b[2]),d(a[3],b[3])*2.4,d(a[4],b[4])*1.5)};
const min=L=>{let m=1e9,w;L.forEach((p,i)=>L.forEach((q,j)=>{if(j>i){const x=dist(p,q);if(x<m)m=x,w=[p,q]}}));return[m.toFixed(1),JSON.stringify(w)]};
console.log('8:',min(P));const L=[...P];
for(let k=0;k<8;k++){let b=0,B;for(let h=0;h<360;h+=2)for(const s of[25,35,55,75,90]){const m=Math.min(...L.map(q=>dist([h,s],q)));if(m>b)b=m,B=[h,s]}L.push(B);console.log(L.length,B,b.toFixed(1))}
