// The audit of 12-31 (docs/own-deep-plan.md): what the copied nets pick on boards seen and unseen, and what it is worth.   node tools/own/audit-judge.js DIR (DIR/nets, DIR/labels)
const R=require('path').join(__dirname,'../../'),fs=require('fs');
const J=require(R+'tools/own/label.js'),T=require(R+'tools/own/teacher.js'),E=require(R+'js/engine.js'),info=require(R+'tools/own/data.js').info(),Len=info.length;
const s=process.argv[2],nets={A:T.own(s+'/nets/net-A/net.bin'),half:T.own(s+'/nets/net-A-half/net.bin'),B:T.own(s+'/nets/net-B/net.bin')};
const G={held:[],seenBoth:[],seenAonly:[]};
for(const f of J.under(s+'/labels')){const x=fs.readFileSync(f+'.x'),m=fs.readFileSync(f+'.m'),i=fs.readFileSync(f+'.i');let row=0,at=0;for(const g of J.lines(f)){const by=new Map(g.looks.map(l=>[l.row,l])),grp=Math.floor(g.b/40)%25===0?'held':J.inHalf(g.b)?'seenBoth':'seenAonly';for(let j=0;j<g.n;j++,row++){const c=m[row*16+13],l=by.get(j);if(l){const ok=[];for(let z=0;z<c;z++)ok.push(i.readUInt16LE(2*(at+z)));G[grp].push({x:new Uint8Array(x.subarray(row*Len,(row+1)*Len)),ok,l,b:g.b});}at+=c;}}}
const rnd=(a,n)=>{let r=12345;const o=a.slice();for(let k=o.length-1;k>0;k--){r=(r*1103515245+12345)%2147483648;const z=r%(k+1);[o[k],o[z]]=[o[z],o[k]];}return o.slice(0,n);};
const mean=l=>l.reduce((a,b)=>a+b,0)/l.length;
for(const grp in G){const all=G[grp],S=grp==='held'?all:rnd(all,2500);for(const n in nets){let ch=0,hit=0,op=0,oph=0,un=0,stay=0,moved=0,right=0,unk=0;const by={},best=[];
 for(const q of S){const r=nets[n].run(q.x,E.G,4).logits;let b=q.ok[0];for(const a of q.ok)if(r[a]>r[b])b=a;const l=q.l,j=l.a.indexOf(b),v=l.q.map(J.open16),o=l.kind.startsWith('town')||l.kind.startsWith('openroad');
  if(l.best>0){ch++;hit+=j===l.best;if(o){op++;oph+=j===l.best;}}else{un++;stay+=j===0;}
  if(j!==0){moved++;right+=j===l.best;if(j<0)unk++;}
  const d=j>0?100*(mean(v[j])-mean(v[0].slice(0,v[j].length))):0,bd=100*(mean(v[l.best])-mean(v[0].slice(0,v[l.best].length)));(by[q.b]=by[q.b]||[]).push([d,bd]);}
 const g=Object.values(by),N=S.length,tot=k=>g.reduce((a,l)=>a+l.reduce((x,y)=>x+y[k],0),0)/N,m=tot(0),se=Math.sqrt(g.reduce((a,l)=>a+(l.reduce((x,y)=>x+y[0]-m,0))**2,0))/N;
 console.log(grp,n,'looks',N,'changed',ch,'same%',(100*hit/ch).toFixed(1),'openings%',(100*oph/op).toFixed(1),'unchanged kept%',(100*stay/un).toFixed(1),'left old pick',moved,'of these = look-ahead',right,'untried',unk,'| points a look',m.toFixed(3),'+-',(1.96*se).toFixed(3),'| look-ahead itself (optimistic)',tot(1).toFixed(3));}}
