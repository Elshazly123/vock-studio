import {runWatch} from "./uptime-watch-core.mjs";
const result=await runWatch();
for(const r of result)console.log(JSON.stringify({type:"vock.uptime",...r}));
if(result.some(r=>!r.ok))process.exitCode=1;
