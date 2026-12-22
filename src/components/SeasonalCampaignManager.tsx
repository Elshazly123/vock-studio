"use client";
import {useState} from "react";
import HeroMotionLab from "./HeroMotionLab";
import FestiveHat from "./FestiveHat";
import {WhatsAppGlyph} from "./WhatsAppButton";
import {NewYearAtmosphere,NewYearEyebrow,SeasonSeam} from "./NewYearSeason";
import {campaignStatus,parseSeasonCampaign,SEASON_TEMPLATES,SEASON_PRESETS,SEASON_DENSITIES,seasonHeroAttributes,type SeasonalCampaign,type SeasonPreset,type SeasonDensity} from "@/lib/seasonal-campaign";
import {publishSeasonCampaign} from "@/lib/seasonal-campaign-actions";
import type {HeroMotionSettings} from "@/lib/hero-motion-settings";
import {t as strings,type Locale} from "@/lib/i18n";
import type {CSSProperties} from "react";
import "./seasonal-manager.css";

type Initial={campaign:SeasonalCampaign;revision:string;updatedAt:string|null;updatedBy:string|null;invalid:boolean};
type Photo={src:string;unoptimized:boolean};
const presetNames:Record<SeasonPreset,[string,string]>={"new-year":["رأس السنة","New Year"],ramadan:["رمضان","Ramadan"],eid:["العيد","Eid"],"black-friday":["بلاك فرايدي","Black Friday"]};
const densityNames:Record<SeasonDensity,[string,string]>={none:["بدون جسيمات","No particles"],low:["هادئ","Subtle"],balanced:["متوازن","Balanced"],high:["أوضح","More visible"]};
const palette=["#e5ad76","#d5b36e","#eb8247","#f1d6b5","#c77b47"];
export default function SeasonalCampaignManager({locale,initial,photos,config,now}:{locale:Locale;initial:Initial;photos:Photo[];config:HeroMotionSettings;now:number}){
 const ar=locale==="ar",t=(a:string,b:string)=>ar?a:b,s=strings(locale);
 const [saved,setSaved]=useState(initial),[draft,setDraft]=useState(initial.campaign);
 const [showPreview,setShowPreview]=useState(true),[compare,setCompare]=useState(false);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState<{text:string;error:boolean}|null>(null);
 const parsed=parseSeasonCampaign(draft),dirty=JSON.stringify(draft)!==JSON.stringify(saved.campaign)||saved.invalid;
 const status=campaignStatus(saved.campaign,now);
 const statusText={active:t("مفعّلة الآن","Live now"),off:t("متوقفة","Off"),scheduled:t("مجدولة","Scheduled"),expired:t("انتهت","Ended")}[status];
 const change=<K extends keyof SeasonalCampaign>(key:K,value:SeasonalCampaign[K])=>{setDraft(old=>({...old,[key]:value}));setMessage(null)};
 function choosePreset(preset:SeasonPreset){setDraft(old=>({...old,preset,...SEASON_TEMPLATES[preset]}));setMessage(null);}
 async function save(value:SeasonalCampaign,stop=false){
  setBusy(true);setMessage(null);
  try{
   const res=await publishSeasonCampaign(value,saved.revision);
   if(!res.ok){
    setMessage({error:true,text:res.error==="conflict"?t("الإعدادات اتغيرت من مدير آخر. اعمل تحديث للصفحة قبل الحفظ.","Settings changed in another session. Refresh before saving."):res.error==="permission"?t("ليس لديك صلاحية الحفظ.","You do not have permission to publish."):t("راجع النصوص والتاريخ واللون.","Check the dates, text and color.")});
    return;
   }
   setSaved({campaign:res.campaign,revision:res.revision,updatedAt:res.updatedAt,updatedBy:res.updatedBy,invalid:false});
   // Emergency stop never publishes other in-progress form edits.
   setDraft(old=>stop?{...old,enabled:false}:res.campaign);
   setMessage({error:false,text:stop?t("تم إيقاف الحملة. التعديلات الأخرى ما زالت مسودة.","Campaign stopped. Other changes remain unsaved."):t("تم حفظ الحملة. ستظهر حسب المدة المحددة.","Campaign saved. It will appear during the selected dates.")});
  }catch{setMessage({error:true,text:t("تعذر الحفظ. لم يتم تأكيد التغيير؛ حدّث الصفحة للتحقق ثم حاول مرة أخرى.","Save was not confirmed. Refresh to verify, then retry.")})}
  finally{setBusy(false)}
 }
 const previewCampaign=compare||!parsed?null:parsed;
 const updateTime=saved.updatedAt?new Intl.DateTimeFormat(ar?"ar-EG":"en-GB",{timeZone:"Africa/Cairo",dateStyle:"medium",timeStyle:"short"}).format(new Date(saved.updatedAt)):null;
 return <section className="vock-season-manager">
  <div className="sc-heading">
   <div><h1>{t("المناسبات الموسمية","Seasonal campaigns")}</h1><p>{t("غيّر أجواء الصفحة الرئيسية مؤقتًا من غير تعديل تصميم الموقع الأساسي أو الأسعار.","Update the homepage atmosphere without changing the core design or prices.")}</p></div>
   <div className="sc-status" data-status={status}><span/>{statusText}</div>
  </div>
  <div className="sc-current">
   <div><small>{t("الحملة المحفوظة","Published campaign")}</small><strong>{presetNames[saved.campaign.preset][ar?0:1]}</strong><span dir="ltr">{saved.campaign.start} → {saved.campaign.end}</span></div>
   {updateTime&&<div><small>{t("آخر تحديث (القاهرة)","Last update (Cairo)")}</small><strong>{updateTime}</strong><span dir="auto">{saved.updatedBy}</span></div>}
   {saved.campaign.enabled&&<button type="button" className="sc-button sc-stop" disabled={busy} onClick={()=>save({...saved.campaign,enabled:false},true)}>{t("إيقاف الحملة فورًا","Stop campaign now")}</button>}
  </div>
  {saved.invalid&&<p className="sc-alert" role="alert">{t("الإعدادات المحفوظة غير صالحة؛ المؤثرات متوقفة. راجع الحملة واحفظها من جديد.","Saved settings are invalid; effects are off. Review and save again.")}</p>}
  <fieldset className="sc-card" disabled={busy}>
   <legend>{t("نوع المناسبة","Campaign template")}</legend>
   <div className="sc-presets">{SEASON_PRESETS.map(p=><button type="button" key={p} className="sc-preset" aria-pressed={draft.preset===p} onClick={()=>choosePreset(p)}><span className="sc-swatch" style={{backgroundColor:SEASON_TEMPLATES[p].accent}}/><span>{presetNames[p][ar?0:1]}</span></button>)}</div>
   <p className="sc-help">{t("اختيار القالب يغيّر ألوان ونصوص وكثافة وزينة المؤثرات. راجع التواريخ بنفسك، خصوصًا رمضان والعيد.","The template changes the theme, copy, density and decorations. Set dates yourself, especially Ramadan and Eid.")}</p>
   <div className="sc-grid">
    <label><span>{t("بداية الحملة","Start date")}</span><input type="date" min="2000-01-01" max="2099-12-31" value={draft.start} onChange={e=>change("start",e.target.value)} required/></label>
    <label><span>{t("آخر يوم ظهور","Last visible day")}</span><input type="date" min={draft.start||"2000-01-01"} max="2099-12-31" value={draft.end} onChange={e=>change("end",e.target.value)} required/></label>
    <label className="sc-toggle sc-span"><input type="checkbox" checked={draft.enabled} onChange={e=>change("enabled",e.target.checked)}/><span><strong>{t("تفعيل العرض خلال المدة","Enable during campaign dates")}</strong><small>{t("يبدأ وينتهي تلقائيًا حسب تاريخ القاهرة؛ آخر يوم مشمول.","Starts and ends automatically using Cairo dates; the end day is inclusive.")}</small></span></label>
   </div>
  </fieldset>
  <fieldset className="sc-card" disabled={busy}>
   <legend>{t("النصوص والهوية","Copy & atmosphere")}</legend>
   <div className="sc-grid">
    <label><span>{t("عنوان المناسبة — عربي","Arabic occasion title")}</span><input dir="rtl" value={draft.labelAr} required maxLength={28} onChange={e=>change("labelAr",e.target.value)}/></label>
    <label><span>{t("عنوان المناسبة — English","English occasion title")}</span><input dir="ltr" value={draft.labelEn} required maxLength={28} onChange={e=>change("labelEn",e.target.value)}/></label>
    <label><span>{t("التهنئة — عربي","Arabic greeting")}</span><input dir="rtl" value={draft.greetingAr} required maxLength={72} onChange={e=>change("greetingAr",e.target.value)}/></label>
    <label><span>{t("التهنئة — English","English greeting")}</span><input dir="ltr" value={draft.greetingEn} required maxLength={72} onChange={e=>change("greetingEn",e.target.value)}/></label>
    <div className="sc-color"><label><span>{t("لون المؤثرات","Atmosphere color")}</span><input type="color" value={draft.accent} onChange={e=>change("accent",e.target.value)}/></label><div className="sc-palette" role="group" aria-label={t("ألوان مقترحة","Suggested colors")}>{palette.map(color=><button key={color} type="button" aria-label={color} aria-pressed={draft.accent===color} onClick={()=>change("accent",color)} style={{backgroundColor:color}}/>)}<small dir="ltr">{draft.accent.toUpperCase()}</small></div></div>
    <label><span>{t("كثافة المؤثرات","Particle density")}</span><select value={draft.density} onChange={e=>change("density",e.target.value as SeasonDensity)}>{SEASON_DENSITIES.map(d=><option key={d} value={d}>{densityNames[d][ar?0:1]}</option>)}</select><small>{t("الموبايل يستخدم تلقائيًا نصف عدد الجسيمات.","Mobile uses half the particles automatically.")}</small></label>
   </div>
   <div className="sc-toggles">{([["logoShimmer","لمعة نحاسية على اللوجو","Logo shimmer"],["sectionTransition","انتقال ناعم بعد الهيرو","Soft hero-to-content transition"],["buttonShimmer","لمعة على زر الحجز","Booking button shimmer"]] as const).map(([key,a,b])=><label key={key} className="sc-toggle"><input type="checkbox" checked={draft[key]} onChange={e=>change(key,e.target.checked)}/><span>{t(a,b)}</span></label>)}{draft.preset==="new-year"&&<label className="sc-toggle"><input type="checkbox" checked={draft.festiveHats} onChange={e=>change("festiveHats",e.target.checked)}/><span>{t("طاقية بابا نويل على اللوجو والواتساب","Santa hats on logo and WhatsApp")}</span></label>}</div>
  </fieldset>
  <section className="sc-card sc-preview-card">
   <div className="sc-preview-head"><div><h2>{t("معاينة قبل النشر","Live draft preview")}</h2><p>{t("المعاينة خاصة بك، حتى لو الحملة متوقفة أو موعدها في المستقبل. لا تتغير الصفحة العامة إلا بعد الحفظ.","This preview is private, even if the campaign is off or scheduled. The public page changes only after saving.")}</p></div><div className="sc-preview-actions"><button type="button" className="sc-button" aria-pressed={compare} onClick={()=>{setCompare(!compare);setShowPreview(true)}}>{compare?t("عرض المناسبة","Show campaign"):t("مقارنة بالشكل العادي","Compare normal design")}</button><button type="button" className="sc-button" aria-expanded={showPreview} onClick={()=>setShowPreview(!showPreview)}>{showPreview?t("إخفاء المعاينة","Hide preview"):t("عرض المعاينة","Show preview")}</button></div></div>
   {showPreview&&<div className="vock-season-preview">
    <div className="sc-mock-header"><span dir="ltr" className="vock-season-preview-mark vock-festive-wordmark">VOCK<span>©</span><FestiveHat variant="logo"/></span><span>{t("معاينة فقط","Preview only")}</span></div>
    {photos.length>=2?<HeroMotionLab frames={photos} ar={ar} title1={s.hero_title_1} title2={s.hero_title_2} eyebrow={s.hero_eyebrow} description={s.hero_sub} cta={s.hero_cta} config={config} adminPreview seasonEditor campaign={previewCampaign}/>:<section className="vock-hero vock-cinematic-hero sc-fallback" {...seasonHeroAttributes(previewCampaign)} style={previewCampaign?{"--season-accent":previewCampaign.accent} as CSSProperties:undefined}>
     {previewCampaign&&<NewYearAtmosphere campaign={previewCampaign}/>}<div className="vock-intro vock-cinematic-intro"><NewYearEyebrow ar={ar} eyebrow={s.hero_eyebrow} campaign={previewCampaign}/><h1>{s.hero_title_1} <span>{s.hero_title_2}</span></h1><p>{s.hero_sub}</p><span className="btn-primary">{s.hero_cta}</span></div>
    </section>}
    <div className="sc-festive-whatsapp-position" aria-hidden="true"><span className="sc-festive-whatsapp vock-festive-whatsapp"><WhatsAppGlyph/><FestiveHat variant="whatsapp"/></span></div>
    <SeasonSeam campaign={previewCampaign}/>
    <div className="sc-mock-services">{[t("بودكاست","Podcast"),t("ريلز","Reels"),t("تصوير فوتوغرافي","Photography"),t("تأجير الاستوديو","Studio rental")].map(label=><span key={label}>{label}</span>)}</div>
   </div>}
   {!parsed&&<p className="sc-alert" role="alert">{t("أكمل النصوص والتواريخ بشكل صحيح لتظهر المعاينة.","Complete valid dates and text to preview.")}</p>}
  </section>
  <div className="sc-savebar">
   <div><strong>{dirty?t("تعديلات غير محفوظة","Unsaved changes"):t("الحملة محفوظة","Campaign saved")}</strong><small>{t("حفظ الإعدادات ينشر الحملة المحددة فقط، بدون تعديل الأسعار أو الحجوزات.","Saving only publishes these seasonal settings. Prices and bookings are unchanged.")}</small></div>
   <div className="sc-preview-actions"><button type="button" className="sc-button" disabled={!dirty||busy} onClick={()=>{setDraft(saved.campaign);setMessage(null)}}>{t("إلغاء التعديلات","Discard changes")}</button><button type="button" className="sc-button sc-primary" disabled={!dirty||!parsed||busy} onClick={()=>{if(parsed)void save(parsed)}}>{busy?t("جاري الحفظ…","Saving…"):t("حفظ الحملة","Save campaign")}</button></div>
  </div>
  {message&&<p className={message.error?"sc-alert":"sc-success"} role={message.error?"alert":"status"}>{message.text}</p>}
 </section>
}
