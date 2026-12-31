// The audit of 12-31 (docs/own-deep-plan.md): does a second set of 32 worlds change the pick to the same move?   node tools/own/audit-repeat.js DIR (the leak maps' files)
const R=require('path').join(__dirname,'../../');
const L=require(R+'tools/own/leak.js'),D=require(R+'js/own/own-deep.js');
const games=L.read(L.under(process.argv[2]));const h=1;
const plan={...D.PLAN,top:4,min:0.02,sure:0.9,rounds:2,halve:true,worlds:32,c:0.01};
const T={};const add=(k,w,o)=>{const t=T[k]=T[k]||{n:0,look:0};t.n++;t.look+=w;for(const x in o)t[x]=(t[x]||0)+w*o[x];};
const F={},M={};for(const g of games){const by=new Set(g.decs.map(d=>d.s));for(const k of by)M[k]=(M[k]||0)+g.count[k];}
for(const g of games){const by={};for(const d of g.decs)by[d.s]=(by[d.s]||0)+1;
 for(const d of g.decs){const C=d.a.map((_,j)=>j).filter(j=>j<4&&(j===0||d.p[j]>=0.02));if(C.length<2||d.p[0]>=0.9)continue;const w=L.freq(games,d.s)*g.count[d.s]/by[d.s]/M[d.s];
  const H=[0,1].map(s=>L.half(d,s));const P=H.map(A=>{const r=D.rank(C.map(j=>d.p[j]),plan,(i,k)=>d.val[C[i]][h][A[k]]/200);return C[r.best];});
  for(const s of [0,1]){const b=P[s],o=P[1-s];const gain=b?100*L.above(d,b,H[1-s],3):0;let z=0;if(b){const v=H[s].map(i=>(d.val[b][h][i]-d.val[0][h][i])/200),m=v.reduce((a,x)=>a+x,0)/v.length,sd=Math.sqrt(v.reduce((a,x)=>a+(x-m)**2,0)/(v.length-1));z=m/(sd/Math.sqrt(v.length)||1e-9);}
   const op=['town1','town2','openroad1','openroad2'].includes(d.kind)?'opening':'later';
   for(const k of ['all',op]){add(k,w/2,{chg:b?1:0,same:b&&b===o?1:0,othkeep:b&&!o?1:0,gain});
   if(b)add(k+' z'+(z<1?'<1':z<2?'1-2':z<3?'2-3':'3+'),w/2,{chg:1,same:b===o?1:0,othkeep:!o?1:0,gain});
   else add(k+' kept',w/2,{same:o===0?1:0});}
  }}}
for(const k of Object.keys(T).sort()){const t=T[k];console.log(k.padEnd(14),'n',t.n,'looks/seat-game',t.look.toFixed(2),'changed%',(100*(t.chg||0)/t.look).toFixed(1),'same pick by other half % of changed',(100*t.same/(t.chg||t.look)).toFixed(1),'other half keeps',(100*(t.othkeep||0)/(t.chg||1)).toFixed(1),'points a game',(t.gain||0).toFixed(2));}

