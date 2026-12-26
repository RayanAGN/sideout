const fs=require('fs');const fl=process.argv.slice(2);const D=fl.map(f=>{const s=JSON.parse(fs.readFileSync(f)).scenarios;return Object.fromEntries((Array.isArray(s)?s:Object.entries(s).map(([k,v])=>({id:k,...v}))).map(x=>[x.id||x.name,x]))});
const k0=Object.keys(D[0])[0];console.log(k0,Object.keys(D[0][k0]).join(),JSON.stringify(D[0][k0]).slice(0,900));
