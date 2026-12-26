/* finding 8: box checked on a day that fits = the schedule of the box unchecked */
module.exports=async({X,run,p})=>{const cl=o=>JSON.parse(JSON.stringify(o));
 const ids=(process.env.IDS||'153').split(',').map(Number);let diff=0,fit=0;
 for(const i of ids){const s=X.genRandom(77,i);s.seed=5;s.ev.rules=Object.assign({},s.ev.rules);const u=cl(s);u.ev.rules.maxPlay=2;const k=cl(s);k.ev.rules.maxPlay=3;const a=await run(u),b=await run(k);
  if(a.err||b.err){console.log(i,'ERR');continue}
  if(a.late===0){fit++;if(a.fp!==b.fp){diff++;console.log(i,'DIFF ON A DAY THAT FITS',a.end,b.end,JSON.stringify(a.v),JSON.stringify(b.v))}}}
 console.log('days that fit',fit,'different',diff);
};
