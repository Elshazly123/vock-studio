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
 const section=p.getByRole('navigation',{name:'Administration sections'});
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
 phase='owner floating chat';
 await p.getByRole('button',{name:'Bulbul Studio AI Manager',exact:true}).click();
 const ownerChat=p.getByRole('dialog',{name:'Bulbul Studio manager'});
 await ownerChat.getByText("Today's priorities",{exact:true}).waitFor();
 await ownerChat.getByText('Review past-session balances',{exact:true}).waitFor();
 await ownerChat.getByRole('textbox',{name:'Your message'}).fill('What is recorded cash?');
 await ownerChat.getByRole('button',{name:'Send',exact:true}).click();
 await ownerChat.getByText('Local response · no AI',{exact:true}).waitFor();
 assert.ok((await ownerChat.innerText()).includes('300 EGP'));
 await ownerChat.getByRole('button',{name:'Close conversation'}).click();
 phase='AI assistant permission and live catalogue';
 await p.goto(origin+'/admin/ai');
 await p.getByRole('heading',{name:'VOCK AI Manager',exact:true}).waitFor();
 await p.getByRole('button',{name:'Executive overview',exact:true}).click();
 await p.getByText('Confirmed today',{exact:true}).waitFor();
 await p.getByText('Direct site data',{exact:true}).waitFor();
 phase='Manager real aggregate priorities and finance separation';
 await p.getByRole('heading',{name:'Action priorities',exact:true}).waitFor();
 await p.getByRole('heading',{name:'Review past-session balances',exact:true}).waitFor();
 await p.getByRole('heading',{name:'Overdue editing deliveries',exact:true}).waitFor();
 await p.getByRole('heading',{name:'Quotations expiring soon',exact:true}).waitFor();
 const managerFinance=p.locator('[data-manager-module="finance"]');
 await managerFinance.getByText('Balance on past sessions',{exact:true}).locator('..').getByText('300 EGP',{exact:true}).waitFor();
 await managerFinance.getByText('Net recorded cash this month',{exact:true}).locator('..').getByText('675 EGP',{exact:true}).waitFor();
 await managerFinance.getByText('Past sessions with balance',{exact:true}).locator('..').getByText('1',{exact:true}).waitFor();
 const managerRequest=(topic,locale='en')=>p.evaluate(async({topic,locale})=>{let r=await fetch('/admin/ai/ask',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({topic,locale})});return {status:r.status,data:await r.json()}},{topic,locale});
 const realManager=await managerRequest('overview');
 assert.equal(realManager.status,200);assert.equal(realManager.data.modelCalls,0);assert.equal(realManager.data.mode,'local');assert.equal(realManager.data.sections.length,6);assert.deepEqual(realManager.data.unavailable,[]);
 assert.equal(JSON.stringify(realManager.data).includes('manager-fixture@example.invalid'),false);
 assert.equal(JSON.stringify(realManager.data).includes('01100000001'),false);
 assert.equal(JSON.stringify(realManager.data).includes('qa-manager-past'),false);
 await p.setViewportSize({width:390,height:844});
 await p.getByRole('heading',{name:'Action priorities',exact:true}).waitFor();
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
 await p.setViewportSize({width:1440,height:900});
 console.log('Browser: six live manager modules, manual priority cards, zero model calls, past balance excludes prepaid and cancelled booking, cash includes cancellation and wallet movements, PII absent, narrow viewport passed.');

 assert.equal(await p.evaluate(async()=>{const r=await fetch('/admin/ai/ask',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({locale:'en',topic:'delete'})});return r.status}),400);
 const assistantCtx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 await assistantCtx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const assistant=await assistantCtx.newPage();
 await assistant.goto(origin+'/ar');
 await assistant.getByRole('button',{name:/^(Decline|رفض)$/}).click();
 phase='mobile Arabic floating chat';
 await assistant.getByRole('button',{name:'اسأل بلبل',exact:true}).click();
 const popup=assistant.getByRole('dialog',{name:'بلبل - مساعد VOCK'});
 await popup.getByRole('textbox',{name:'رسالتك'}).fill('عايز إيجار لوكيشن');
 await popup.getByRole('button',{name:'إرسال',exact:true}).click();
 await popup.getByText('رد محلي · بدون AI',{exact:true}).waitFor();
 assert.ok((await popup.innerText()).includes('جنيه'));
 await popup.getByRole('textbox',{name:'رسالتك'}).fill('عايز ساعتين إيجار لوكيشن ومعايا 750 جنيه');
 await popup.getByRole('button',{name:'إرسال',exact:true}).click();
 await popup.getByText('ترشيحات مؤكدة من الكتالوج',{exact:true}).waitFor();
 assert.equal(await popup.getByRole('link',{name:'اختار السيت والمواعيد',exact:true}).getAttribute('href'),'/ar/sets?categoryId=qa-location&hours=2');
 assert.equal(await assistant.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
 assert.equal(await assistant.evaluate(()=>sessionStorage.getItem('vock.analytics.visit.v1')),null);
 await popup.getByRole('button',{name:'إغلاق المحادثة'}).click();
 assert.equal(new URL(assistant.url()).pathname,'/ar');
 assert.equal(await assistant.evaluate(async()=>{let r=await fetch('/admin/ai/chat',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({locale:'ar',messages:[{role:'user',content:'الحسابات'}]})});return r.status}),403);
 await assistant.goto(origin+'/assistant?lang=ar');
 await assistant.getByRole('button',{name:'إيجار لوكيشن',exact:true}).click();
 await assistant.getByText('بيانات الموقع مباشرة',{exact:true}).waitFor();
 assert.ok(await assistant.locator('article').getByText(/جنيه/).count()>0);
 phase='guided sales select service';
 await assistant.locator('#sales-service').selectOption('location');
 phase='guided sales fill minimum hours and budget';
 await assistant.locator('#sales-quantity').fill('2');
 await assistant.locator('#sales-budget').fill('750');
 const submitSales=async(page,label)=>{
   const response=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/assistant'&&r.request().method()==='POST');
   await page.getByRole('button',{name:label,exact:true}).click();
   const r=await response;const result=await r.json();
   console.log('Browser guided request '+JSON.stringify({status:r.status(),kind:result.kind??null,match:result.status??null,options:result.options?.length??0,error:result.error??null}));
   assert.equal(r.status(),200);return result;
 };
 phase='guided sales submit session recommendation';
 const sessionResult=await submitSales(assistant,'اعرض الباقات المناسبة');
 assert.equal(sessionResult.status,'matched');assert.equal(sessionResult.options[0].price,750);
 phase='guided sales exact session CTA';
 const matched=assistant.getByRole('link',{name:'اختار السيت والمواعيد',exact:true});
 await matched.waitFor();assert.equal(await matched.getAttribute('href'),'/ar/sets?categoryId=qa-location&hours=2');
 assert.equal(await assistant.locator('article').filter({has:matched}).getByText(/جنيه/).count()>0,true);
 phase='guided sales budget rejection';
 await assistant.locator('#sales-budget').fill('100');
 const overBudget=await submitSales(assistant,'اعرض الباقات المناسبة');assert.equal(overBudget.status,'over_budget');
 await assistant.getByText(/مفيش اختيار حالي يحقق طلبك/).waitFor();
 assert.equal(await matched.count(),0);
 phase='guided sales contact-only package';
 await assistant.locator('#sales-intent').selectOption('hours_package');
 await assistant.locator('#sales-quantity').fill('20');
 await assistant.locator('#sales-budget').fill('6000');
 const credits=await submitSales(assistant,'اعرض الباقات المناسبة');assert.equal(credits.status,'matched');assert.equal(credits.options[0].action.kind,'contact');assert.equal(credits.options[0].deposit,null);
 const contactOnly=assistant.getByRole('link',{name:'فتح تفاصيل الباقة',exact:true});await contactOnly.waitFor();
 assert.equal(await contactOnly.getAttribute('href'),'/ar/pricing?service=location');assert.equal(await matched.count(),0);
 assert.equal(await assistant.evaluate(()=>sessionStorage.getItem('vock.analytics.visit.v1')),null);
 console.log('Browser: guided session price and exact selection, no over-budget offer, staff-only credits and opted-out analytics passed.');

 assert.equal(await assistant.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
 const denied=await assistant.evaluate(async()=>{const r=await fetch('/admin/ai/ask',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({locale:'ar',topic:'finance'})});return r.status});
 assert.equal(denied,403);
 await assistantCtx.close();
 await p.goto(origin+'/admin');
 console.log('Browser: owner-only AI manager, live public pricing, mobile Arabic, invalid tasks denied and model disabled passed.');
 phase='AI controls, zero budget and manual approval';
 await p.goto(origin+'/admin/ai/settings');
 await p.getByRole('heading',{name:'AI foundation & permissions',exact:true}).waitFor();
 const aiView=()=>p.evaluate(async()=>{let r=await fetch('/admin/ai/control');if(!r.ok)throw Error('AI control GET');return r.json()});
 const aiCommand=cmd=>p.evaluate(async cmd=>{let r=await fetch('/admin/ai/control',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(cmd)});return {status:r.status,data:await r.json()}},cmd);
 const beforeAi=await aiView();
 assert.equal(beforeAi.modelCallsAllowed,0);assert.equal(beforeAi.control.modelMonthlyLimit,0);
 assert.ok(beforeAi.usage.some(x=>x.audience==='owner'&&x.outcome==='local'));
 assert.ok(beforeAi.usage.some(x=>x.audience==='customer'&&x.outcome==='local'));
 await p.getByRole('button',{name:'Create review request',exact:true}).click();
 await p.getByRole('button',{name:'Approve review',exact:true}).click();
 await p.getByText(/Approved for manual review/).waitFor();
 const approval=(await aiView()).approvals.find(x=>x.status==='approved');
 assert.ok(approval);
 assert.equal((await aiCommand({action:'decision',id:approval.id,decision:'rejected'})).status,409);
 const {modelMonthlyLimit,...settings}=beforeAi.control;
 const updated=await aiCommand({action:'settings',...settings,customerEnabled:false,managerTopics:settings.managerTopics.filter(m=>m!=='finance')});
 assert.equal(updated.status,200);assert.equal(updated.data.control.customerEnabled,false);
 assert.equal(updated.data.modelCallsAllowed,0);
 const filteredManager=await managerRequest('overview');
 assert.equal(filteredManager.status,200);assert.equal(filteredManager.data.sections.length,5);
 assert.ok(filteredManager.data.sections.every(s=>s.module!=='finance'));
 assert.ok(filteredManager.data.alerts.every(a=>a.module!=='finance'));
 assert.equal((await managerRequest('finance')).status,403);
 console.log('Browser: disabled finance cannot leak through overview and direct topic request is denied.');
 assert.equal((await aiCommand({action:'settings',...settings})).status,409);
 assert.equal((await aiCommand({action:'settings',...settings,modelMonthlyLimit:300})).status,400);
 phase='AI controls anonymous and disabled customer';
 const visitorCtx=await browser.newContext({locale:'en-US'});
 await visitorCtx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const visitor=await visitorCtx.newPage();await visitor.goto(origin+'/assistant');
 assert.equal(await visitor.evaluate(async()=>{const r=await fetch('/api/assistant',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({locale:'en',question:'location rental'})});return r.status}),403);
 assert.equal(await visitor.evaluate(async()=>{const r=await fetch('/admin/ai/control');return r.status}),403);
 assert.equal(await visitor.evaluate(async()=>{const r=await fetch('/admin/ai/control',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'request',kind:'booking_review'})});return r.status}),403);
 const restored=await aiCommand({action:'settings',...settings,version:updated.data.control.version});
 assert.equal(restored.status,200);assert.equal(restored.data.control.customerEnabled,true);
 assert.equal(await visitor.evaluate(async()=>{const r=await fetch('/api/assistant',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({locale:'en',question:'location rental'})});return r.status}),200);
 const restricted=await aiCommand({action:'settings',...settings,version:restored.data.control.version,customerTopics:settings.customerTopics.filter(x=>x!=='location')});
 assert.equal(restricted.status,200);
 const filteredCatalog=await visitor.evaluate(async()=>{const r=await fetch('/api/assistant',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({kind:'faq',locale:'en',topic:'catalog'})});return {status:r.status,data:await r.json()}});
 assert.equal(filteredCatalog.status,200);assert.deepEqual(filteredCatalog.data.facts,[]);
 assert.equal((await aiCommand({action:'settings',...settings,version:restricted.data.control.version})).status,200);
 await visitorCtx.close();
 phase='AI staff login and permission denial';
 const staffCtx=await browser.newContext({locale:'en-US'});
 await staffCtx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const staff=await staffCtx.newPage();await staff.goto(origin+'/admin/login');
 await staff.locator('input[name=username]').fill('qa-staff');await staff.locator('input[name=password]').fill(password);
 await staff.locator('button[type=submit]').click();await staff.waitForURL(origin+'/admin');
 await staff.getByText('Rehearsal staff',{exact:true}).waitFor();
 assert.equal(await staff.evaluate(async()=>{let r=await fetch('/admin/ai/control');return r.status}),403);
 assert.equal(await staff.evaluate(async()=>{let r=await fetch('/admin/ai/control',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'request',kind:'booking_review'})});return r.status}),403);
 assert.equal(await staff.evaluate(async()=>{let r=await fetch('/admin/ai/ask',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({locale:'en',topic:'finance'})});return r.status}),403);
 assert.equal(await staff.getByRole('button',{name:'Bulbul Studio AI Manager',exact:true}).count(),0);
 assert.equal(await staff.evaluate(async()=>{let r=await fetch('/admin/ai/chat',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({locale:'en',messages:[{role:'user',content:'finance'}]})});return r.status}),403);
 await staff.goto(origin+'/admin/ai/settings');await staff.waitForURL(origin+'/admin');await staffCtx.close();
 await p.goto(origin+'/admin');
 console.log('Browser: AI controls, owner decisions, stale and budget spoof rejected, disabled public access, anonymous denial and real staff denial passed.');
 phase='saved quotation and private acceptance';
 await p.goto(origin+'/admin/quotations?new=1');
 const editor=p.locator('.va-quotation-editor');
 await editor.getByLabel('اسم العميل أو الشركة',{exact:true}).fill('Synthetic quote customer');
 await editor.getByLabel('المشروع',{exact:true}).fill('Synthetic production');
 await editor.getByLabel('صالح حتى',{exact:true}).fill(new Date(Date.now()+14*86400000).toISOString().slice(0,10));
 await editor.getByLabel('الخدمة',{exact:true}).fill('Synthetic rehearsal session');
 await editor.getByLabel('سعر الوحدة EGP',{exact:true}).fill('800');
 const print=editor.getByRole('button',{name:'طباعة / حفظ PDF',exact:true});
 assert.equal(await print.isDisabled(),true);
 await editor.getByRole('button',{name:'حفظ مسودة',exact:true}).click();
 await editor.getByText('تم حفظ المسودة',{exact:true}).waitFor();
 assert.equal(await print.isEnabled(),true);
 await editor.getByLabel('المشروع',{exact:true}).fill('Synthetic revised production');
 assert.equal(await print.isDisabled(),true);
 await editor.getByRole('button',{name:'إصدار رابط العميل',exact:true}).click();
 await editor.getByText('تم إصدار العرض',{exact:true}).waitFor();
 assert.equal(await print.isEnabled(),true);
 const privateUrl=await editor.locator('input[readonly][dir=ltr]').inputValue();
 assert.equal(new URL(privateUrl).origin,origin);
 assert.match(new URL(privateUrl).pathname,/^\/quote\/[a-f0-9]{64}$/);
 const clientContext=await browser.newContext();
 await clientContext.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const quoteClient=await clientContext.newPage();
 await quoteClient.goto(privateUrl);
 await quoteClient.getByText('Synthetic revised production',{exact:true}).waitFor();
 assert.equal(await quoteClient.getByRole('button',{name:'طباعة / حفظ PDF',exact:true}).isVisible(),true);
 await quoteClient.getByRole('button',{name:'قبول العرض',exact:true}).click();
 await quoteClient.getByText('تم قبول العرض، سيتم تنسيق الحجز مع الاستوديو.',{exact:true}).waitFor();
 await clientContext.close();
 await p.goto(origin+'/admin');
 console.log('Browser: saved quotation, dirty-draft PDF protection and private customer acceptance passed.');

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
 phase='home category navigation and real published work';
 const home=await mobile.goto(origin+'/?utm_source=instagram&utm_medium=paid_social');assert.equal(home.status(),200);
 await mobile.getByRole('button',{name:'Allow analytics',exact:true}).click();
 await mobile.waitForFunction(()=>{const v=JSON.parse(sessionStorage.getItem('vock.analytics.visit.v1')||'null');return v?.seen?.includes('visit')&&v.channel==='paid'&&v.entry==='home';});
 const showcase=mobile.locator('#home-portfolio');
 await showcase.getByRole('heading',{name:title,exact:true}).waitFor();
 assert.equal(await showcase.locator('nav').count(),0);
 assert.equal(await showcase.locator('video,iframe').count(),0);
 assert.equal(await showcase.locator('a[href="/portfolio"]').count(),1);
 await mobile.getByRole('heading',{name:'Every set, a different story.',exact:true}).waitFor();
 assert.equal(await mobile.locator('.vock-rail-locations .vock-rail-track').count(),1);
 assert.equal(await mobile.locator('.mobile-booking').isVisible(),true);
 assert.equal(await mobile.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
 console.log('Browser: restored homepage hero, compact selected work and single portfolio entry passed.');
 await mobile.goto(origin+'/portfolio');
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
 await mobile.getByRole('button',{name:/^Play video/}).click();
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
 phase='mixed project photo gallery';
 await mobile.getByRole('button',{name:'Close',exact:true}).click();
 await mobile.getByRole('button',{name:'View photos (1)',exact:true}).click();
 const gallery=mobile.getByRole('dialog',{name:/Photo gallery/});
 await gallery.locator('img').waitFor();
 await mobile.waitForFunction(()=>{const img=document.querySelector('dialog[open] img');return img&&img.complete&&img.naturalWidth>0;});
 await gallery.getByRole('button',{name:'Close',exact:true}).click();
 await mobile.getByRole('button',{name:'Copy project link',exact:true}).waitFor();
 assert.match(await mobile.getByRole('link',{name:'Back to portfolio',exact:true}).getAttribute('href'),/^\/portfolio\?category=/);
 console.log('Browser: mixed project photo gallery and public sharing navigation passed.');
 phase='unpublish';
 await button('Unpublish').click();await button('Publish').waitFor();
 assert.equal((await pub.request.get(origin+media)).status(),404);
 await button('Publish').click();await button('Unpublish').waitFor();
 assert.equal((await pub.request.get(origin+media,{headers:{range:'bytes=0-31'}})).status(),206);
 phase='warm public contact and catalog caches';
 const beforeCatalog=await mobile.goto(origin+'/sets');assert.equal(beforeCatalog.status(),200);
 const previousFooter=await mobile.locator('footer').innerText();
 const newAddress='Synthetic QA cache address';
 assert.ok(!previousFooter.includes(newAddress));
 phase='settings lazy load and public invalidation';
 await section.getByRole('button',{name:'Website settings',exact:true}).click();
 const address=p.getByText('العنوان',{exact:true}).locator('xpath=following-sibling::input[1]');
 await address.fill(newAddress);
 await p.getByRole('button',{name:/حفظ التعديلات/}).click();
 await p.getByText('اتحفظ ✓',{exact:false}).waitFor();
 const updatedContact=await mobile.goto(origin+'/sets');assert.equal(updatedContact.status(),200);
 assert.ok((await mobile.locator('footer').innerText()).includes(newAddress));
 console.log('Browser: deferred admin settings and warm public contact cache invalidation passed.');
 phase='catalog upload';
 await section.getByRole('button',{name:'Sets & photos',exact:true}).click();
 await p.locator('input[type=file][accept="image/*"]').first().setInputFiles(image);
 const catalog=p.locator('img[src^="/catalog-media/"]').first();await catalog.waitFor();
 const catalogPath=await catalog.getAttribute('src');assert.match(catalogPath,/^\/catalog-media\/[a-f0-9]{64}\.jpg$/);
 const catalogResponse=await pub.request.get(origin+catalogPath);assert.equal(catalogResponse.status(),200);
 assert.match(catalogResponse.headers()['cache-control']??'',/immutable/);
 phase='warm catalog cache invalidation';
 await mobile.goto(origin+'/sets');
 assert.ok(await mobile.locator('main img').evaluateAll((images,asset)=>images.some(img=>[img.getAttribute('src')??'',img.getAttribute('srcset')??''].some(value=>{try{return decodeURIComponent(value).includes(asset)}catch{return false}})),catalogPath));
 console.log('Browser: publish controls, catalog image and warm catalog cache invalidation passed.');
 phase='catalog selected package summary';
 await mobile.goto(origin+'/sets?categoryId=qa-location&hours=1');
 await mobile.getByText('Selected package',{exact:true}).waitFor();
 phase='catalog set details link';
 const photoCard=mobile.locator('li.vock-set-catalog-item').filter({has:mobile.locator('img')}).first();
 const detailLink=photoCard.getByRole('link',{name:/^Photos and details of /});
 const detailURL=await detailLink.getAttribute('href');
 assert.match(detailURL,/^\/sets\/[^?]+\?categoryId=qa-location&hours=1$/);
 phase='catalog selected detail navigation';
 await detailLink.click();
 await mobile.getByRole('link',{name:'Continue with selected package'}).waitFor();
 const chosenBook=await mobile.getByRole('link',{name:'Continue with selected package'}).getAttribute('href');
 assert.match(chosenBook,/^\/book\/[^?]+\?categoryId=qa-location&hours=1$/);
 phase='catalog gallery image loaded';
 await mobile.waitForFunction(()=>[...document.querySelectorAll('main img')].some(img=>img.complete&&img.naturalWidth>0));
 phase='catalog gallery open';
 await mobile.getByRole('button',{name:'Enlarge photo'}).click();
 const setGallery=mobile.getByRole('dialog',{name:/^Photos of /});
 await setGallery.waitFor();
 phase='catalog gallery close';
 await setGallery.getByRole('button',{name:'Close',exact:true}).click();
 phase='catalog stale credit-only selection';
 await mobile.goto(origin+'/sets?categoryId=qa-location&hours=20');
 await mobile.getByText('That package is no longer available.',{exact:false}).waitFor();
 assert.equal(await mobile.locator('a[href^="/book/"][href*="hours=20"]').count(),0);
 phase='catalog pricing credit and brief';
 await mobile.goto(origin+'/pricing?service=location');
 await mobile.getByRole('heading',{name:'Hours packages',exact:true}).waitFor();
 assert.equal(await mobile.getByRole('link',{name:'Contact to book & pay',exact:true}).count(),0);
 assert.equal(await mobile.getByText('Prepaid hours — use across sessions',{exact:true}).count(),0);
 assert.equal(await mobile.locator('#custom select').inputValue(),'location');
 assert.equal(await mobile.getByRole('link',{name:'Review on WhatsApp',exact:true}).count(),0);
 phase='catalog service credit consistency';
 await mobile.goto(origin+'/en/services/studio-rental-cairo');
 await mobile.getByRole('heading',{name:'Hours packages',exact:true}).waitFor();
 console.log('Browser: current package preserved through set details, gallery dialog, credit-only options, and localized quote entry passed.');
 phase='consenting assistant lead form';
 await mobile.goto(origin+'/assistant?lang=en');
 await mobile.locator('#sales-service').selectOption('location');
 await mobile.locator('#sales-quantity').fill('1');
 await mobile.locator('#sales-budget').fill('400');
 const telemetry=[];
 mobile.on('response',async r=>{if(new URL(r.url()).pathname==='/api/conversions'){try{telemetry.push({event:r.request().postDataJSON()?.event,status:r.status(),ok:(await r.json()).ok===true})}catch{}}});
 const consentingResult=await submitSales(mobile,'Find matching packages');assert.equal(consentingResult.status,'matched');
 phase='consenting assistant session selection link';
 const lead=mobile.getByRole('link',{name:'Choose set & times',exact:true});
 await lead.waitFor();assert.equal(await lead.getAttribute('href'),'/sets?categoryId=qa-location&hours=1');
 phase='consenting assistant page and result events';
 try{
  await mobile.waitForFunction(()=>{const v=JSON.parse(sessionStorage.getItem('vock.analytics.visit.v1')||'null');return v?.seen?.includes('assistant')&&v.seen.includes('assistant_result');});
 }catch(e){
  console.log('Assistant telemetry status '+JSON.stringify({events:telemetry,choice:await mobile.evaluate(()=>localStorage.getItem('vock.analytics.choice.v1')==='yes'),seen:await mobile.evaluate(()=>JSON.parse(sessionStorage.getItem('vock.analytics.visit.v1')||'null')?.seen??[])}));throw e;
 }
 phase='consenting assistant navigation';
 await lead.click();
 await mobile.waitForURL(origin+'/sets?categoryId=qa-location&hours=1');
 phase='consenting assistant booking click measured';
 try{await mobile.waitForFunction(()=>JSON.parse(sessionStorage.getItem('vock.analytics.visit.v1')||'null')?.seen?.includes('assistant_booking'));}catch(e){console.log('Assistant click telemetry '+JSON.stringify(telemetry));throw e;}
 console.log('Browser: assistant visit, guided request and booking action recorded with opt-in.');
 phase='customer booking';
 await mobile.goto(origin+'/book/qa-set-a?categoryId=qa-location&hours=1');
 const date=new Date(Date.now()+7*86400000).toISOString().slice(0,10);
 // Wait for hydration and the fresh availability response for the chosen day.
 await mobile.locator('input[type=date]').waitFor();
 await mobile.waitForFunction(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Next: your details');return b&& !document.querySelector('main')?.innerText.includes('Loading times');});
 {
 const dateField=mobile.locator('input[type=date]');
 const slotResponse=mobile.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname.startsWith('/book/qa-set-'));
 await dateField.fill(date);assert.equal(await dateField.inputValue(),date);
 assert.equal((await slotResponse).status(),200);
 }
 phase='selected day available slot';
 await mobile.getByRole('button',{name:'10:00',exact:true}).click();
 await mobile.getByRole('button',{name:'Next: your details',exact:true}).click();
 phase='customer contact fields';
 await mobile.getByPlaceholder('Full name').fill('Synthetic CI customer');
 await mobile.getByPlaceholder('01xxxxxxxxx').fill('01000000000');
 await mobile.getByPlaceholder('name@email.com').fill('fixture@example.invalid');
 await mobile.getByRole('checkbox',{name:/^Cancel .*refund of the deposit/}).check();
 assert.equal(await mobile.getByRole('checkbox',{name:/^I agree to receive the booking confirmation/}).isChecked(),false);
 phase='stale quote rejection after admin price change';
 await section.getByRole('button',{name:'Services & pricing',exact:true}).click();
 const price=p.getByText('السعر بعد الخصم (يتحسب لوحده، أو عدّله يدوي)',{exact:true}).first().locator('xpath=following-sibling::input[1]');
 const initialPrice=Number(await price.inputValue());
 assert.equal(initialPrice,400);
 await price.fill(String(initialPrice+25));
 const priceSaved=p.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/admin');
 await price.blur();assert.equal((await priceSaved).status(),200);
 await mobile.getByRole('button',{name:'Submit booking request',exact:true}).click();
 await mobile.getByText('السعر أو العربون اتغير، راجع الباقة والكوبون قبل تأكيد الحجز',{exact:true}).waitFor();
 assert.equal(new URL(mobile.url()).pathname,'/book/qa-set-a');
 console.log('Browser: stale booking quote rejected after price change.');
 phase='fresh quote and customer booking';
 await mobile.goto(origin+'/book/qa-set-a?categoryId=qa-location&hours=1');
 // Wait for hydration and the fresh availability response for the chosen day.
 await mobile.locator('input[type=date]').waitFor();
 await mobile.waitForFunction(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Next: your details');return b&& !document.querySelector('main')?.innerText.includes('Loading times');});
 {
 const dateField=mobile.locator('input[type=date]');
 const slotResponse=mobile.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname.startsWith('/book/qa-set-'));
 await dateField.fill(date);assert.equal(await dateField.inputValue(),date);
 assert.equal((await slotResponse).status(),200);
 }
 phase='selected day available slot';
 await mobile.getByRole('button',{name:'10:00',exact:true}).click();
 await mobile.getByRole('button',{name:'Next: your details',exact:true}).click();
 phase='customer contact fields';
 await mobile.getByPlaceholder('Full name').fill('Synthetic CI customer');
 await mobile.getByPlaceholder('01xxxxxxxxx').fill('01000000000');
 await mobile.getByPlaceholder('name@email.com').fill('fixture@example.invalid');
 await mobile.getByRole('checkbox',{name:/^Cancel .*refund of the deposit/}).check();
 assert.equal(await mobile.getByRole('checkbox',{name:/^I agree to receive the booking confirmation/}).isChecked(),false);
 await mobile.getByRole('button',{name:'Submit booking request',exact:true}).click();
 await mobile.waitForURL('**/book/confirm/**');
 await mobile.goto(origin+'/book/qa-set-b?categoryId=qa-location&hours=1');
 await mobile.locator('input[type=date]').fill(date);
 const slot=mobile.getByRole('button',{name:'10:00',exact:true});
 await slot.waitFor();await mobile.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='10:00'&&!b.disabled));
 const exp=await p.evaluate(async()=>{const r=await fetch('/admin/bookings/export',{credentials:'same-origin'});return {status:r.status,hasCustomer:(await r.text()).includes('Synthetic CI customer')};});assert.equal(exp.status,200);assert.ok(exp.hasCustomer);
 console.log('Browser: pending booking leaves cross-set availability open and admin CSV passes.');
 phase='conversion report pending then confirmed';
 await p.goto(origin+'/admin');
 await section.getByRole('button',{name:'Website analytics',exact:true}).click();
 phase='conversion pending metrics';
 await p.getByTestId('conversion-visits').waitFor();
 assert.equal(await p.getByTestId('conversion-visits').innerText(),'1');
 assert.equal(await p.getByTestId('conversion-pending').innerText(),'1');
 assert.equal(await p.getByTestId('conversion-confirmed').innerText(),'0');
 phase='confirm synthetic booking via owner';
 await section.getByRole('button',{name:'Bookings',exact:true}).click();
 await p.getByRole('row').filter({hasText:'Synthetic CI customer'}).getByRole('button',{name:'تأكيد',exact:true}).click();
 await p.getByRole('row').filter({hasText:'Synthetic CI customer'}).getByText('مؤكد',{exact:true}).waitFor();
 phase='confirmed cross-set unavailable slot';
 await mobile.goto(origin+'/book/qa-set-b?categoryId=qa-location&hours=1');
 await mobile.locator('input[type=date]').waitFor();
 await mobile.getByRole('button',{name:'Refresh availability',exact:true}).waitFor();
 await mobile.locator('input[type=date]').fill(date);
 const refreshSlot=mobile.getByRole('button',{name:'Refresh availability',exact:true});
 await refreshSlot.click();
 await mobile.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>/^10:00/.test(b.textContent.trim())&&b.disabled));
 assert.equal(await mobile.getByRole('button',{name:/^10:00/}).isDisabled(),true);
 console.log('Browser: confirmation closes cross-set slot.');
 phase='conversion confirmed metrics';

 await section.getByRole('button',{name:'Website analytics',exact:true}).click();
 await p.getByTestId('conversion-confirmed').waitFor();
 assert.equal(await p.getByTestId('conversion-confirmed').innerText(),'1');
 assert.equal(await p.getByTestId('conversion-rate').innerText(),'100%');
 for(const id of ['visits','results','booking-clicks','confirmed-visits'])assert.equal(await p.getByTestId('assistant-'+id).innerText(),'1');
 assert.equal(await p.getByTestId('assistant-quote-clicks').innerText(),'0');
 console.log('Browser: consent-based assistant result, booking click and confirmed booking linkage measured without extra visit.');

 await p.getByRole('row').filter({hasText:'Instagram'}).filter({hasText:'Paid'}).waitFor();
 await p.getByRole('row').filter({hasText:'Home'}).waitFor();
 console.log('Browser: first-touch paid Instagram source and home entry verified in owner report.');
 console.log('Browser: optional first-party Instagram visit attributed to real pending then confirmed booking.');
 phase='SEO service pages and preview index protection';
 for(const [url,lang,title] of [
  ['/services/podcast-studio-cairo','ar','استوديو تصوير بودكاست في مدينة نصر، القاهرة'],
  ['/en/services/podcast-studio-cairo','en','Podcast recording studio in Nasr City, Cairo'],
  ['/services/reels-studio-cairo','ar','استوديو تصوير ريلز ومحتوى سوشيال ميديا في القاهرة'],
  ['/en/services/photography-studio-cairo','en','Photography studio in Nasr City, Cairo']
 ]){
  phase='localized service '+lang+' '+url.split('/').at(-1);
  const response=await mobile.goto(origin+url);assert.equal(response.status(),200);
  assert.match(response.headers()['x-robots-tag']??'',/noindex/);
  await mobile.locator('article[lang="'+lang+'"]').getByRole('heading',{name:title,exact:true}).waitFor();
  assert.ok((await mobile.title()).includes(title));
  assert.equal(await mobile.locator('html').getAttribute('lang'),lang);
  assert.equal(await mobile.locator('link[rel=canonical]').count(),0);
 }
 assert.equal((await pub.request.get(origin+'/services/unknown')).status(),404);
 assert.ok((await (await pub.request.get(origin+'/robots.txt')).text()).includes('Disallow: /'));
 for(const route of ['/ar','/ar/sets','/ar/pricing','/ar/portfolio','/ar/sets/qa-set-a','/ar/policy']){
  phase='Arabic catalog '+route;
  const response=await mobile.goto(origin+route);assert.equal(response.status(),200);
  assert.equal(await mobile.locator('html').getAttribute('lang'),'ar');
  assert.equal(await mobile.locator('html').getAttribute('dir'),'rtl');
  assert.match(response.headers()['x-robots-tag']??'',/noindex/);
  assert.equal(await mobile.locator('link[rel=canonical]').count(),0);
 }
 phase='switch Arabic pricing to exact English URL';
 await mobile.goto(origin+'/ar/pricing?service=location');
 await mobile.getByRole('button',{name:'EN',exact:true}).click();
 await mobile.waitForURL(origin+'/pricing?service=location');
 await mobile.waitForFunction(()=>document.documentElement.lang==='en');
 phase='analytics refusal in a clean browser';
 const declined=await browser.newContext({locale:'en-US'});
 await declined.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 const dpage=await declined.newPage();let analyticsCalls=0;
 dpage.on('request',req=>{if(new URL(req.url()).pathname==='/api/conversions')analyticsCalls++});
 await dpage.goto(origin+'/?utm_source=facebook&utm_medium=cpc');
 await dpage.getByRole('button',{name:'Decline',exact:true}).click();
 await dpage.goto(origin+'/portfolio');
 assert.equal(await dpage.evaluate(()=>sessionStorage.getItem('vock.analytics.visit.v1')),null);
 assert.equal(analyticsCalls,0);
 await declined.close();
 console.log('Browser: service and Arabic catalog language, language switch with query retained, preview noindex and analytics refusal passed.');
 phase='portfolio core category creation';
 await section.getByRole('button',{name:'Portfolio',exact:true}).click();
 const verticalVideo=path.join(process.env.RUNNER_TEMP,'vock-test-vertical.webm');
 execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','lavfi','-i','color=c=orange:s=180x320:r=12','-t','2','-c:v','libvpx','-threads','1',verticalVideo],{stdio:'ignore'});
 for(const [category,title,files] of [
  ['podcast','Synthetic homepage podcast',[video]],
  ['reels','Synthetic homepage reel',[verticalVideo]],
  ['photography','Synthetic homepage photography',[image]],
 ]){
  phase='open '+category+' uploader';
  await button('Upload new work').click();
  const form=p.locator('section.card-frame').filter({has:p.getByRole('heading',{name:'Add new work',exact:true})});
  await form.waitFor();
  phase='select '+category+' media';
  await form.locator('input[type=file][multiple]').setInputFiles(files);
  await form.getByPlaceholder('e.g. AI Podcast').fill(title);
  phase='select '+category+' category';
  const select=form.locator('select');
  console.log(JSON.stringify({category,selectCount:await select.count(),expectedOptionCount:await select.locator('option[value="portfolio-'+category+'"]').count()}));
  await select.selectOption('portfolio-'+category);
  phase='publish '+category+' project';
  const publish=form.getByRole('button',{name:'Upload & publish',exact:true});
  p.once('dialog',d=>d.accept());
  await publish.click();
  await form.waitFor({state:'hidden',timeout:60000});
  await p.getByText('Work uploaded and published',{exact:true}).waitFor({timeout:60000});
  console.log('Browser: synthetic '+category+' published.');
 }
 phase='home real core category content';
 assert.equal((await mobile.goto(origin+'/')).status(),200);
 const homeWork=mobile.locator('#home-portfolio');
 for(const title of ['Synthetic homepage podcast','Synthetic homepage reel','Synthetic homepage photography']){
  await homeWork.getByRole('heading',{name:title,exact:true}).waitFor();
 }
 assert.equal(await homeWork.locator('nav,video,iframe').count(),0);
 assert.equal(await homeWork.locator('a[href="/portfolio"]').count(),1);
 assert.equal(await homeWork.locator('.vock-home-work-row').count(),1);
 phase='portfolio real core category layout';
 assert.equal((await mobile.goto(origin+'/portfolio')).status(),200);
 const portfolio=mobile.locator('#portfolio-page');
 const layouts=[
  ['podcast','Podcasts','Synthetic homepage podcast','wide','16:9'],
  ['reels','Reels','Synthetic homepage reel','vertical','9:16'],
  ['photography','Photography','Synthetic homepage photography','wide','4:3'],
 ];
 for(const [category,label,title,layout,aspect] of layouts){
  phase='published '+category+' card and aspect';
  const collection=portfolio.locator('section[aria-label="'+label+'"]');
  const item=collection.locator('.portfolio-grid-'+layout+' > li').filter({has:mobile.getByRole('heading',{name:title,exact:true})});
  await item.waitFor();
  const filter=portfolio.locator('nav a[href="/portfolio?category='+category+'"]');
  assert.equal(await filter.count(),1);
  // The thumb uses the real CSS aspect ratio, not a removed data-aspect attribute.
  const card=item.locator('.vock-collection-thumb');
  const bounds=await card.boundingBox();assert.ok(bounds&&bounds.width>0&&bounds.height>0);
  const [w,h]=aspect.split(':').map(Number);assert.ok(Math.abs(bounds.width/bounds.height-w/h)<0.06);
 }
 assert.equal(await portfolio.locator('video,iframe').count(),0);
 phase='responsive compact portfolio sizing';
 const mobileSizes=await portfolio.evaluate(el=>({
  pageOverflow:document.documentElement.scrollWidth>innerWidth+1,
  rail:getComputedStyle(el.querySelector('.vock-rail-track')).overflowX,
  podcast:el.querySelector('section[aria-label="Podcasts"] .vock-collection-thumb').getBoundingClientRect().width,
  reel:el.querySelector('section[aria-label="Reels"] .vock-collection-thumb').getBoundingClientRect().width,
  photo:el.querySelector('section[aria-label="Photography"] .vock-collection-thumb').getBoundingClientRect().width,
  photoColumns:getComputedStyle(el.querySelector('section[aria-label="Photography"] .portfolio-grid')).gridTemplateColumns.split(' ').length
 }));
 console.log('Browser mobile sizing '+JSON.stringify(mobileSizes));
 assert.equal(mobileSizes.pageOverflow,false);assert.equal(mobileSizes.rail,'auto');
 assert.equal(mobileSizes.photoColumns,2);
 assert.ok(mobileSizes.podcast<=210&&mobileSizes.reel<=172&&mobileSizes.photo<=190);
 const desktopPortfolio=await ctx.newPage();
 try{
  await desktopPortfolio.goto(origin+'/portfolio');
  await desktopPortfolio.locator('#portfolio-page section[aria-label="Podcasts"] .vock-collection-thumb').waitFor();
  const sizes=await desktopPortfolio.locator('#portfolio-page').evaluate(el=>({
   pageOverflow:document.documentElement.scrollWidth>innerWidth+1,
   columns:getComputedStyle(el.querySelector('section[aria-label="Podcasts"] .portfolio-grid')).gridAutoColumns,
   reelColumns:getComputedStyle(el.querySelector('section[aria-label="Reels"] .portfolio-grid')).gridAutoColumns,
   photoColumns:getComputedStyle(el.querySelector('section[aria-label="Photography"] .portfolio-grid')).gridTemplateColumns.split(' ').length,
   podcast:el.querySelector('section[aria-label="Podcasts"] .vock-collection-thumb').getBoundingClientRect().width,
   reel:el.querySelector('section[aria-label="Reels"] .vock-collection-thumb').getBoundingClientRect().width,
   photo:el.querySelector('section[aria-label="Photography"] .vock-collection-thumb').getBoundingClientRect().width
  }));
  console.log('Browser desktop sizing '+JSON.stringify(sizes));
  assert.equal(sizes.pageOverflow,false);
  assert.equal(sizes.photoColumns,4);
  assert.ok(sizes.podcast<=282&&sizes.reel<=192&&sizes.photo<=242);
  console.log('Browser: compact responsive portfolio widths and desktop columns passed.');
 }finally{await desktopPortfolio.close();}
 phase='photo gallery and filtered category navigation';
 const photoCollection=portfolio.locator('section[aria-label="Photography"]');
 await photoCollection.getByRole('button',{name:'View photos (1)',exact:true}).click();
 const directGallery=portfolio.getByRole('dialog',{name:/Photo gallery — Synthetic homepage photography/});
 await directGallery.locator('img').waitFor();await directGallery.getByRole('button',{name:'Close',exact:true}).click();
 await portfolio.getByRole('navigation',{name:'Portfolio categories'}).getByRole('link',{name:'Reels',exact:true}).click();
 await mobile.waitForURL('**/portfolio?category=reels');
 assert.equal(await portfolio.locator('section[aria-label="Podcasts"]').count(),0);
 await portfolio.locator('section[aria-label="Reels"]').getByRole('heading',{name:'Synthetic homepage reel',exact:true}).waitFor();
 assert.equal(await portfolio.locator('.vock-rail-track').count(),0);
 const filteredReels=portfolio.locator('section[aria-label="Reels"] .portfolio-grid');
 assert.equal(await filteredReels.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),2);
 console.log('Browser: categories and filters confined to portfolio page; no autoplay.');
 phase='logout';
 await button('Sign out').click();await p.waitForURL('**/admin/login');
 assert.equal((await ctx.request.get(origin+'/admin/bookings/export')).status(),403);
 console.log('Browser: sign-out passed.');
 }finally{await browser.close();}
}
main().catch(()=>{console.error('Browser acceptance failed at '+phase+' (no secrets logged).');process.exitCode=1;});
