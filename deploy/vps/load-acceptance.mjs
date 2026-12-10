import assert from 'node:assert/strict';
if(process.env.GITHUB_ACTIONS!=='true'||process.env.CI!=='true'||process.env.GITHUB_REPOSITORY!=='Elshazly123/vock-studio')throw Error('CI only');
const paths=['/','/sets','/pricing','/portfolio','/api/health'];const times=[];
for(let batch=0;batch<8;batch++)await Promise.all(paths.map(async path=>{const start=performance.now();const r=await fetch('http://127.0.0.1:3080'+path,{signal:AbortSignal.timeout(15000)});assert.equal(r.status,200);await r.arrayBuffer();times.push(performance.now()-start);}));
times.sort((a,b)=>a-b);console.log('Bounded smoke load: '+times.length+'/40 HTTP 200; p95 '+Math.round(times[Math.ceil(times.length*.95)-1])+' ms (CI only).');
