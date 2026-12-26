/* finding 7: third matches in a row that do not start right after the second */
module.exports=async({X,run,p})=>{const cl=o=>JSON.parse(JSON.stringify(o));
 const ids=(process.env.IDS||'209,213,216').split(',').map(Number);
 for(const i of ids){const s=X.genRandom(77,i);s.seed=5;s.ev.rules=Object.assign({},s.ev.rules,{maxPlay:3});const u=cl(s);u.ev.rules.maxPlay=2;
  const b=await run(s),a=await run(u);if(b.err||a.err){console.log(i,'ERR',b.err||a.err);continue}
  const g=b.run.filter(r=>r.gaps.some(x=>x>0));
  console.log(i,s.desc,'| off',a.end,'late',a.late,'| on',b.end,'late',b.late,'thirds',b.thirds,'hard',b.hard.length,'| runs',b.run.length,'not b2b',g.length,JSON.stringify(g.slice(0,2)));}
};
