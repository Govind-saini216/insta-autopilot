const CLAMP=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const ease=(x)=>{x=CLAMP(x);return x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2};
const back=(x)=>{x=CLAMP(x);const c1=1.9,c3=c1+1;return 1+c3*Math.pow(x-1,3)+c1*Math.pow(x-1,2)};
const pop=(t,t0,d=.35)=>back((t-t0)/d);

function phoneBig(inner, t, x=540, y=900, sc=1){return `<g transform="translate(${x} ${y}) scale(${sc})">
  <rect x="-330" y="-640" width="660" height="1280" rx="80" fill="#111" stroke="#2a1a12" stroke-width="10"/>
  <rect x="-300" y="-610" width="600" height="1220" rx="60" fill="#f7f7fb"/>
  <rect x="-70" y="-596" width="140" height="26" rx="13" fill="#111"/>${inner}</g>`}
function searchUI(t,showResults,mark,query,results,missing){
  const q=query||'mithai near me'; const n=Math.floor(CLAMP(t/1.2)*q.length);
  let s=`<rect x="-260" y="-520" width="520" height="90" rx="45" fill="#fff" stroke="#c9ccd8" stroke-width="4"/>
  <circle cx="-210" cy="-475" r="18" fill="none" stroke="#666" stroke-width="6"/><line x1="-197" y1="-462" x2="-184" y2="-449" stroke="#666" stroke-width="6" stroke-linecap="round"/>
  <text x="-160" y="-460" font-family="B" font-weight="700" font-size="40" fill="#222">${q.slice(0,n)}${(t*2|0)%2&&n<q.length?'|':''}</text>`;
  if(showResults){
    s+=`<rect x="-260" y="-400" width="520" height="260" rx="24" fill="#d8efd5"/>
      <path d="M-260 -300 q140 -40 260 20 t260 -10" stroke="#fff" stroke-width="22" fill="none"/>
      <g>${[[-140,-330],[60,-250],[170,-350]].map(([px,py],i)=>`<g transform="translate(${px} ${py}) scale(${back(t*1.6-i*.2)})"><path d="M0 0 q-34 -40 0 -70 q34 30 0 70z" fill="#e8492a" stroke="#2a1a12" stroke-width="4"/><circle cy="-44" r="10" fill="#fff"/></g>`).join('')}</g>`;
    const items=(results&&results.length?results:[['Verma Sweets','4.6','Order on WhatsApp'],['Laddu Ghar','4.4','Open now'],['Mithaas Corner','4.3','Delivery']]).slice(0,3);
    items.forEach(([nm,r,sub],i)=>{const yy=-110+i*200, a=pop(t,0.25+i*0.25);
      s+=`<g transform="translate(0 ${yy}) scale(${a})"><rect x="-260" y="-80" width="520" height="170" rx="24" fill="#fff" stroke="#e1e3ea" stroke-width="4"/>
        <rect x="-235" y="-55" width="120" height="120" rx="18" fill="${['#f6a400','#f472b6','#60a5fa'][i]}"/>
        <text x="-95" y="-12" font-family="B" font-weight="800" font-size="42" fill="#222">${nm}</text>
        <text x="-95" y="38" font-family="B" font-weight="700" font-size="32" fill="#f59e0b">★ ${r}</text>
        <text x="20" y="38" font-family="B" font-weight="700" font-size="28" fill="${i==0?'#16a34a':'#666'}">${sub}</text></g>`;});
    if(mark){const a=pop(t,mark);s+=`<g transform="translate(0 520) rotate(-6) scale(${a})"><rect x="-250" y="-70" width="500" height="140" rx="20" fill="#fff0f0" stroke="#e11d48" stroke-width="8"/>
      <text x="0" y="-8" text-anchor="middle" font-family="B" font-weight="800" font-size="40" fill="#e11d48">${missing||'Sharma Sweets?'}</text>
      <text x="0" y="44" text-anchor="middle" font-family="B" font-weight="800" font-size="38" fill="#e11d48">NOT FOUND ✗</text></g>`;}
  }
  return s;
}
function chatUI(t,msgs,start=0.2,gap=.45,header,label){
  let s=`<rect x="-300" y="-610" width="600" height="130" rx="0" fill="#1f8a5a"/><text x="-230" y="-528" font-family="B" font-weight="800" font-size="40" fill="#fff">${header||'Sharma Sweets · Orders'}</text>
  <rect x="-300" y="-480" width="600" height="1090" fill="#eae3d7"/>`;
  msgs.forEach((m,i)=>{const a=pop(t,start+i*gap,.3);if(a<=0)return;const yy=-400+i*165;
    s+=`<g transform="translate(-260 ${yy}) scale(${a})"><rect x="0" y="0" width="470" height="130" rx="26" fill="#fff" stroke="#c9c2b4" stroke-width="3"/>
      <text x="26" y="52" font-family="B" font-weight="800" font-size="38" fill="#1f8a5a">${label||'New order ✓'}</text>
      <text x="26" y="102" font-family="B" font-weight="700" font-size="36" fill="#222">${m}</text></g>`;});
  return s;
}
function card(x,y,a,n,title,color,icon){
  return `<g transform="translate(${x} ${y}) scale(${a})"><rect x="-400" y="-95" width="800" height="190" rx="36" fill="#fff" stroke="#2a1a12" stroke-width="7"/>
  <circle cx="-300" cy="0" r="62" fill="${color}" stroke="#2a1a12" stroke-width="6"/><text x="-300" y="22" text-anchor="middle" font-family="B" font-weight="800" font-size="66" fill="#fff">${n}</text>
  <text x="-210" y="20" font-family="B" font-weight="800" font-size="54" fill="#1d1d1d">${title}</text>${icon||''}</g>`;
}
function bigText(txt,x,y,a,color='#e11d48',size=170,rot=-6){return `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${a})"><text x="0" y="0" text-anchor="middle" font-family="B" font-weight="800" font-size="${size}" fill="${color}" stroke="#2a1a12" stroke-width="10" paint-order="stroke">${txt}</text></g>`}

export { CLAMP, ease, back, pop, phoneBig, searchUI, chatUI, card, bigText };
