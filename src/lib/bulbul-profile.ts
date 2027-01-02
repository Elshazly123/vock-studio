// A fictional character, never a staff biography or a studio founding date.
export function biography(q:string,ar:boolean){
 const s=q.replace(/(?:^| )اي(?= |$)/g,m=>m+"ه").replace(/^و(?=اتولدت|مولود|سنك|عيد ميلادك|انت |بتحب|عمرك)/,"").replace(/^(?:هو |طب |طيب )?(?:يا بلبل |بلبل )?(?:انت |انتا |انته )?/,"").replace(/ يا بلبل$/,"");
 const parts=s.split(/ (?:و(?!لادتك) ?|and )/).map(x=>x.replace(/^انت /,""));
 const info=parts.map(x=>{
  if(/^(?:عندك كام سن[هة]|كام سن[هة] عندك|عمرك (?:كام|قد ايه)|سنك كام|كام سن[هة]|how old are you|your age)$/.test(x))return ar?"سنّي ٢٩ سنة":"I’m 29";
  if(/^(?:منين|من فين|مولود فين|اتولدت فين|مكان (?:ميلادك|ولادتك)(?: فين)?|where (?:were you born|are you from))$/.test(x))return ar?"اتولدت في مدينة نصر بالقاهرة":"I was born in Nasr City, Cairo";
  if(/^(?:عيد ميلادك امتي|تاريخ ميلادك ايه|اتولدت امتي|when is your birthday)$/.test(x))return ar?"عيد ميلادي أول يناير":"my birthday is January 1";
  if(/^(?:بتحب ايه(?: تعمل| في حياتك| يا بلبل)?|ايه اللي بتحبه|هواياتك ايه|what do you like)$/.test(x))return ar?"بحب تصوير الشارع والقهوة السادة، وباخد بالي من التفاصيل اللي بتفرق في اللقطة":"I like street photography, black coffee and the little details in a shot";
  if(/^(?:حقيقي|بني ادم|انسان|انسان ولا روبوت|روبوت|are you (?:real|human))$/.test(x))return ar?"أنا بلبل، طائر افتراضي ومساعد VOCK بالذكاء الاصطناعي.":"I’m Bulbul, VOCK’s virtual bird and AI assistant.";
  if(/^(?:احكيلي قصتك|ايه حكايتك|حكايتك ايه|احكيلي عن حياتك|tell me your story)$/.test(x))return ar?"أنا بلبل، طائر VOCK الافتراضي. في حكايتي عندي ٢٩ سنة واتولدت في مدينة نصر. كنت بتفرّج على التصوير من فوق حامل الإضاءة، ومن ساعتها بسأل قبل كل لقطة «عايز اللي يشوفها يعمل إيه؟»":"I’m Bulbul, VOCK’s virtual bird. In my story I’m 29, born in Nasr City, Cairo. Watching shoots from a light stand taught me to ask what the viewer should do next.";
  return "";
 });
 if(info.some(x=>!x))return "";
 if(info.length===1&&/^[Iأ](?:’m Bulbul|نا بلبل)/.test(info[0]))return info[0];
 return (ar?"في حكايتي كطائر افتراضي، ":"In my fictional backstory, ")+info.join(ar?" و":" and ")+".";
}
