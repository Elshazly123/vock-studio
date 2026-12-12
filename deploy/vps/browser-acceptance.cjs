// Ephemeral GitHub Actions runner only; no real client data or external browsing.
const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path');
const {execFileSync}=require('node:child_process');
if(process.env.GITHUB_ACTIONS!=='true'||process.env.CI!=='true'||process.env.GITHUB_REPOSITORY!=='Elshazly123/vock-studio'||process.env.GITHUB_REF!=='refs/heads/vock-portfolio-v2')throw Error('CI only');
const {chromium}=require(process.env.VOCK_PLAYWRIGHT_PATH);
const origin='http://127.0.0.1:3080', title='Synthetic CI work';
const password=fs.readFileSync('deploy/vps/private/qa-owner-password','utf8').trim();
assert.match(password,/^[a-f0-9]{64}$/);
const video=path.join(process.env.RUNNER_TEMP,'vock-test.webm'),image=path.join(process.env.RUNNER_TEMP,'vock-test.jpg');
execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','lavfi','-i','color=c=orange:s=320x180:r=12','-t','2','-c:v','libvpx','-threads','1',video],{stdio:'ignore'});
execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','lavfi','-i','color=c=blue:s=320x180','-frames:v','1','-threads','1',image],{stdio:'ignore'});
let phase='launch';
async function main(){
 const browser=await chromium.launch({...(process.env.VOCK_BROWSER_EXECUTABLE?{executablePath:process.env.VOCK_BROWSER_EXECUTABLE}:{}),headless:true,args:['--no-proxy-server']});
 try{
 const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'en-US'});
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const p=await ctx.newPage();p.setDefaultTimeout(20000);
 const button=name=>p.getByRole('button',{name,exact:true});
 const section=p.getByRole('navigation',{name:'Dashboard sections'});
 phase='anonymous permission';
 await p.goto(origin+'/admin');await p.waitForURL('**/admin/login');
 assert.equal((await ctx.request.get(origin+'/admin/bookings/export')).status(),403);
 phase='owner sign-in';
 await p.locator('input[name=username]').fill('qa-owner');
 await p.locator('input[name=password]').fill(password);
 // Log only bounded, non-secret diagnostic metadata. Never log bodies, URLs with queries, or cookie values.
 const loginResponses=[];
 p.on('response',r=>{if(r.request().method()==='POST'&&new URL(r.url()).origin===origin&&loginResponses.length<10)loginResponses.push(r.status());});
 try {
  await p.locator('button[type=submit]').click();
  await p.waitForURL(origin+'/admin');
  await p.getByText('Rehearsal owner',{exact:true}).waitFor();
 } catch(error) {
  const cookie=(await ctx.cookies()).find(c=>c.name==='vock_session');
  const pathname=new URL(p.url()).pathname;
  console.log(JSON.stringify({loginResponses,location:['/admin','/admin/login','/admin/account'].includes(pathname)?pathname:'other',sessionPresent:!!cookie,sessionSecure:cookie?.secure??null,alertCount:await p.getByRole('alert').count(),errorKind:error?.name==='TimeoutError'?'timeout':'other'}));
  throw error;
 }
 phase='owner session cookie';
 const ownerCookie=(await ctx.cookies()).find(c=>c.name==='vock_session');
 console.log(JSON.stringify({sessionPresent:!!ownerCookie,httpOnly:ownerCookie?.httpOnly??null,secure:ownerCookie?.secure??null}));
 assert.equal(ownerCookie?.httpOnly,true);
 assert.equal(ownerCookie?.secure,true);
 phase='owner authorized export';
 // Use the actual browser cookie policy, not Playwright's separate HTTP client.
 const ownerExportStatus=await p.evaluate(async()=>{const r=await fetch('/admin/bookings/export',{credentials:'same-origin'});await r.text();return r.status;});
 console.log('Browser owner export HTTP '+ownerExportStatus);
 assert.equal(ownerExportStatus,200);
 console.log('Browser: anonymous access denied, actual owner login and authorized export passed.');
 phase='portfolio upload';
 await section.getByRole('button',{name:'Portfolio',exact:true}).click();
 await button('Upload new work').click();
 const quick=p.locator('section').filter({has:p.getByRole('heading',{name:'Add new work',exact:true})}).last();
 await quick.locator('input[type=file][multiple]').setInputFiles([video,image]);
 await quick.getByPlaceholder('e.g. AI Podcast').fill(title);
 await quick.locator('select').selectOption('portfolio-commercial');
 p.once('dialog',d=>d.accept());
 await quick.getByRole('button',{name:'Upload & publish',exact:true}).click();
 await p.getByText('Work uploaded and published',{exact:true}).waitFor({timeout:60000});
 console.log('Browser: actual video and image upload, cover and publish passed.');
 phase='public mobile portfolio';
 const pub=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 await pub.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const mobile=await pub.newPage();mobile.setDefaultTimeout(20000);
 const listing=await mobile.goto(origin+'/portfolio');
 assert.equal(listing.status(),200);
 phase='mobile published title';
 // Diagnose publication without logging markup, credentials or response bodies.
 try {
   await mobile.getByRole('heading',{name:title,exact:true}).first().waitFor();
 } catch(e) {
   console.log(JSON.stringify({pageStatus:listing.status(),renderedWorkCount:await mobile.locator('.portfolio-grid > li').count(),expectedTitlePresent:await mobile.locator('h3').evaluateAll((nodes,title)=>nodes.some(n=>n.textContent?.trim()===title),title),emptyMessage:await mobile.locator('.portfolio-empty').count(),publicHeadingCount:await mobile.locator('h1').count()}));
   throw e;
 }
 phase='mobile project link';
 const projectPath=await mobile.locator('a[href^="/portfolio/work-"]').first().getAttribute('href');
 assert.match(projectPath,/^\/portfolio\/work-[a-f0-9-]+$/);
 phase='mobile project page';
 const detail=await mobile.goto(origin+projectPath);assert.equal(detail.status(),200);
 await mobile.getByRole('heading',{name:title,exact:true}).waitFor();
 phase='mobile player open';
 await mobile.locator('button[aria-haspopup=dialog]').click();
 await mobile.locator('video').waitFor();
 phase='mobile video metadata';
 try { await mobile.waitForFunction(()=>{const v=document.querySelector('video');return v&&v.readyState>=1&&v.videoWidth>0;}); } catch(e) { console.log(JSON.stringify(await mobile.locator('video').evaluate(v=>({readyState:v.readyState,networkState:v.networkState,errorCode:v.error?.code??null,videoWidth:v.videoWidth}))));throw e; }
 const media=await mobile.locator('video').getAttribute('src');assert.match(media,/^\/portfolio\/media\/[a-f0-9-]+$/);
 phase='mobile media range';
 const range=await pub.request.get(origin+media,{headers:{range:'bytes=0-31','sec-fetch-site':'same-origin','sec-fetch-dest':'video'}});
 assert.equal(range.status(),206);assert.equal((await range.body()).length,32);
 phase='mobile invalid range';
 assert.equal((await pub.request.get(origin+media,{headers:{range:'bytes=999999999-'}})).status(),416);
 phase='mobile cross-site denial';
 assert.equal((await pub.request.get(origin+media,{headers:{'sec-fetch-site':'cross-site','sec-fetch-dest':'video'}})).status(),403);
 assert.equal((await pub.request.get(origin+media,{headers:{'sec-fetch-mode':'navigate','sec-fetch-dest':'document'}})).status(),403);
 console.log('Browser: public mobile project, video metadata, byte ranges and cross-site denial passed.');
 phase='unpublish';
 await button('Unpublish').click();await button('Publish').waitFor();
 assert.equal((await pub.request.get(origin+media)).status(),404);
 await button('Publish').click();await button('Unpublish').waitFor();
 assert.equal((await pub.request.get(origin+media,{headers:{range:'bytes=0-31'}})).status(),206);
 phase='catalog upload';
 await section.getByRole('button',{name:'Sets & photos',exact:true}).click();
 await p.locator('input[type=file][accept="image/*"]').first().setInputFiles(image);
 const catalog=p.locator('img[src^="/catalog-media/"]').first();await catalog.waitFor();
 const catalogPath=await catalog.getAttribute('src');assert.match(catalogPath,/^\/catalog-media\/[a-f0-9]{64}\.jpg$/);
 assert.equal((await pub.request.get(origin+catalogPath)).status(),200);
 console.log('Browser: publish controls and catalog image passed.');
 phase='customer booking';
 await mobile.goto(origin+'/book/qa-set-a?categoryId=qa-location&hours=1');
 const date=new Date(Date.now()+7*86400000).toISOString().slice(0,10);
 await mobile.locator('input[type=date]').fill(date);
 await mobile.getByRole('button',{name:'10:00',exact:true}).click();
 await mobile.getByRole('button',{name:'Next: your details',exact:true}).click();
 await mobile.getByPlaceholder('Full name').fill('Synthetic CI customer');
 await mobile.getByPlaceholder('01xxxxxxxxx').fill('01000000000');
 await mobile.getByPlaceholder('name@email.com').fill('fixture@example.invalid');
 await mobile.locator('input[type=checkbox]').check();
 await mobile.getByRole('button',{name:'Confirm booking & pay deposit',exact:true}).click();
 await mobile.waitForURL('**/book/confirm/**');
 await mobile.goto(origin+'/book/qa-set-b?categoryId=qa-location&hours=1');
 await mobile.locator('input[type=date]').fill(date);
 const slot=mobile.getByRole('button',{name:'10:00',exact:true});
 await slot.waitFor();await mobile.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='10:00'&&b.disabled));
 const exp=await p.evaluate(async()=>{const r=await fetch('/admin/bookings/export',{credentials:'same-origin'});return {status:r.status,hasCustomer:(await r.text()).includes('Synthetic CI customer')};});assert.equal(exp.status,200);assert.ok(exp.hasCustomer);
 console.log('Browser: booking, cross-set availability and admin CSV passed.');
 phase='logout';
 await button('Sign out').click();await p.waitForURL('**/admin/login');
 assert.equal((await ctx.request.get(origin+'/admin/bookings/export')).status(),403);
 console.log('Browser: sign-out passed.');
 }finally{await browser.close();}
}
main().catch(()=>{console.error('Browser acceptance failed at '+phase+' (no secrets logged).');process.exitCode=1;});
