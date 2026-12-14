"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { Locale } from "@/lib/i18n";
import PortfolioUploadPanel from "./PortfolioUploadPanel";
import QuickPortfolioUpload from "./QuickPortfolioUpload";
import {
  deletePortfolioCategory, deletePortfolioProject, loadPortfolioManager, publishPortfolioProject, reorderPortfolioProjects,
  savePortfolioCategory, savePortfolioProject, setPortfolioShowreel, setPortfolioHomepage,
} from "@/lib/portfolio-actions";

type Data = Awaited<ReturnType<typeof loadPortfolioManager>>;
type Project = Data["projects"][number];
type Category = Data["categories"][number];
type Mutation = Promise<{ ok: true } | { error: string }>;

const copy = {
  en: {
    heading: "Portfolio manager", projects: "Projects", categories: "Categories", newProject: "Upload new work",
    newCategory: "New category", showreel: "Homepage showreel", none: "No showreel", saveReel: "Save showreel",
    edit: "Edit", remove: "Delete", draft: "Draft", live: "Published", feature: "Featured", preview: "Preview",
    publish: "Publish", unpublish: "Unpublish", save: "Save project", saveCategory: "Save category", cancel: "Cancel",
    titleEn: "English title", titleAr: "Arabic title", client: "Client name (optional)", slug: "URL slug",
    descriptionEn: "English description", descriptionAr: "Arabic description", serviceEn: "English service",
    serviceAr: "Arabic service", category: "Category", labelsEn: "English name", labelsAr: "Arabic name",
    format: "Video layout", landscape: "Horizontal · 16:9", portrait: "Vertical · 9:16", video: "Video URL (optional)",
    cover: "Cover image", help: "JPEG, PNG or WebP, up to 650 KiB. Publishing requires a cover.",
    urlHelp: "Save the project first, then use Upload & manage files. External links are optional.",
    empty: "Create a project to get started.", loading: "Loading portfolio…", saved: "Portfolio updated.",
    failed: "The change could not be saved.", deleteAsk: "Delete this item permanently?", moveUp: "Move up",
    moveDown: "Move down", drag: "Drag to reorder", select: "Select a category",
  },
  ar: {
    heading: "إدارة معرض الأعمال", projects: "المشاريع", categories: "التصنيفات", newProject: "رفع عمل جديد",
    newCategory: "تصنيف جديد", showreel: "عرض الصفحة الرئيسية", none: "بدون عرض", saveReel: "حفظ العرض",
    edit: "تعديل", remove: "حذف", draft: "مسودة", live: "منشور", feature: "مميّز", preview: "معاينة",
    publish: "نشر", unpublish: "إلغاء النشر", save: "حفظ المشروع", saveCategory: "حفظ التصنيف", cancel: "إلغاء",
    titleEn: "العنوان بالإنجليزية", titleAr: "العنوان بالعربية", client: "اسم العميل (اختياري)", slug: "معرّف الرابط",
    descriptionEn: "الوصف بالإنجليزية", descriptionAr: "الوصف بالعربية", serviceEn: "الخدمة بالإنجليزية",
    serviceAr: "الخدمة بالعربية", category: "التصنيف", labelsEn: "الاسم بالإنجليزية", labelsAr: "الاسم بالعربية",
    format: "مقاس الفيديو", landscape: "أفقي · ١٦:٩", portrait: "رأسي · ٩:١٦", video: "رابط الفيديو (اختياري)",
    cover: "صورة الغلاف", help: "JPEG أو PNG أو WebP حتى ٦٥٠ كيلوبايت. يجب إضافة غلاف قبل النشر.",
    urlHelp: "احفظ المشروع أولًا، ثم اختر رفع وإدارة الملفات لإضافة الفيديو والصور الأصلية. الرابط الخارجي اختياري.",
    empty: "أضف مشروعًا للبدء.", loading: "جارٍ تحميل الأعمال…", saved: "تم تحديث معرض الأعمال.",
    failed: "تعذّر حفظ التغيير.", deleteAsk: "حذف هذا العنصر نهائيًا؟", moveUp: "حرّك للأعلى",
    moveDown: "حرّك للأسفل", drag: "اسحب للترتيب", select: "اختر تصنيفًا",
  },
} as const;
type Copy = (typeof copy)[Locale];

const errorsAr: Record<string, string> = {
  "This URL slug is already in use.": "معرّف الرابط مستخدم بالفعل.",
  "This item is still in use. Move its projects first.": "العنصر مستخدم. انقل المشاريع المرتبطة به أولًا.",
  "This item no longer exists.": "العنصر لم يعد موجودًا.",
  "The portfolio changed. Refresh and try again.": "تغيّر معرض الأعمال. حدّث الصفحة وحاول مرة أخرى.",
  "Enter both names and a unique lowercase URL slug.": "أدخل الاسمين ومعرّف رابط فريدًا بحروف صغيرة.",
  "Check both titles, category, URL slug and field lengths.": "راجع العنوانين والتصنيف ومعرّف الرابط وطول الحقول.",
  "Use a YouTube, Vimeo or approved HTTPS MP4/WebM URL.": "استخدم رابط YouTube أو Vimeo أو ملف MP4/WebM من مضيف HTTPS معتمد.",
  "Choose a cover under 650 KiB.": "اختر غلافًا أصغر من ٦٥٠ كيلوبايت.",
  "Choose a still JPEG, PNG or WebP image.": "اختر صورة ثابتة بصيغة JPEG أو PNG أو WebP.",
  "Choose a smaller cover image.": "اختر صورة غلاف أصغر.",
  "The cover could not be decoded. Choose a still JPEG, PNG or WebP image.": "تعذّر قراءة الغلاف. اختر صورة ثابتة بصيغة JPEG أو PNG أو WebP.",
  "Add a cover and check the video URL before publishing.": "أضف غلافًا وراجع رابط الفيديو قبل النشر.",
  "Choose a published project with a valid video.": "اختر مشروعًا منشورًا يحتوي على فيديو صالح.",
  "Remove uploaded media before deleting the project.":"احذف الملفات المرفوعة قبل حذف المشروع.",
  "Unable to verify the uploaded file. Try finishing again.":"الفيديو محفوظ، لكن تعذر التحقق منه. اضغط نشر مرة أخرى أو افتح إدارة الملفات للتحقق.",
  "Uploaded file is incomplete or its format is invalid.":"لم يجتز الملف فحص الحجم أو الصيغة. راجع إدارة الملفات.",
  "Media not available.":"الملف غير متاح للتحقق."
};

const field = "mt-1 w-full rounded-sm border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-neutral-100";
const small = "rounded-sm border border-neutral-700 px-3 py-2 text-xs hover:border-orange-400 disabled:opacity-40";

export default function PortfolioManager({ locale }: { locale: Locale }) {
  const s = copy[locale];
  const [data, setData] = useState<Data | null>(null);
  const [project, setProject] = useState<Project | "new" | null>(null);
  const [category, setCategory] = useState<Category | "new" | null>(null);
  const [mediaId,setMediaId]=useState<string|null>(null);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [quickBusy,setQuickBusy]=useState(false);
  const drag = useRef<string | null>(null);
  const editor = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    loadPortfolioManager().then((next) => { if (active) setData(next); })
      .catch(() => { if (active) { setFailed(true); setMessage(s.failed); } });
    return () => { active = false; };
  }, [s.failed]);

  useEffect(() => { if (project) editor.current?.focus(); }, [project]);

  async function manage(write: () => Mutation, done?: () => void) {
    setBusy(true);
    setMessage("");
    try {
      const result = await write();
      if ("error" in result) {
        setFailed(true);
        setMessage(locale === "ar" ? errorsAr[result.error] ?? s.failed : result.error);
        return;
      }
      setData(await loadPortfolioManager());
      setFailed(false);
      setMessage(s.saved);
      done?.();
    } catch {
      setFailed(true);
      setMessage(s.failed);
    } finally {
      setBusy(false);
    }
  }

  function reorder(source: string, target: string) {
    if (!data || source === target || busy || quickBusy) return;
    const ids = data.projects.map(({ id }) => id);
    const from = ids.indexOf(source);
    const to = ids.indexOf(target);
    if (from < 0 || to < 0) return;
    ids.splice(from, 1);
    ids.splice(to, 0, source);
    void manage(() => reorderPortfolioProjects(ids));
  }

  const title = (entry: Project) => locale === "ar" ? entry.titleAr : entry.titleEn;
  const categoryName = (entry: Category) => locale === "ar" ? entry.nameAr : entry.nameEn;

  return <section lang={locale} dir={locale === "ar" ? "rtl" : "ltr"} className="space-y-7">
    <h2 className="portfolio-display text-3xl">{s.heading}</h2>
    <p aria-live="polite" className={failed ? "text-sm text-red-300" : "text-sm text-orange-300"}>{message}</p>
    {!data && !failed && <p>{s.loading}</p>}
    {data && <>
      <fieldset disabled={busy} className="space-y-6">
        <form key={data.showreelId} className="card-frame flex flex-wrap items-end gap-3 p-4" onSubmit={(event) => {
          event.preventDefault();
          const id = String(new FormData(event.currentTarget).get("showreel") ?? "");
          void manage(() => setPortfolioShowreel(id));
        }}>
          <div className="min-w-0 flex-1 text-sm">
            <label htmlFor="portfolio-showreel">{s.showreel}</label>
            <select id="portfolio-showreel" name="showreel" defaultValue={data.showreelId} className={field}>
              <option value="">{s.none}</option>
              {data.projects.filter((entry) => entry.publishedAt && !entry.hiddenFromHome && (entry.videoUrl||entry.assets.some(a=>a.kind==="video"&&a.readyAt))).map((entry) => <option key={entry.id} value={entry.id}>{title(entry)}</option>)}
            </select>
          </div>
          <button className={small}>{s.saveReel}</button>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-xl font-semibold">{s.projects}</h3>
          <button className="btn-primary" disabled={quickBusy||!data.categories.length} onClick={() => {setMediaId(null);setProject("new")}}>{s.newProject}</button>
        </div>
        {project==="new"&&<div ref={editor} tabIndex={-1}><QuickPortfolioUpload categories={data.categories} locale={locale} onBusy={setQuickBusy} onCancel={()=>setProject(null)} onDone={async(id,published)=>{setData(await loadPortfolioManager());setProject(null);setMediaId(id??null);setFailed(!!id);setMessage(id?(locale==="ar"?"المشروع محفوظ كمسودة. أكمل الرفع من إدارة الملفات.":"Draft saved. Complete the upload in media manager."):(locale==="ar"?(published?"تم رفع العمل ونشره":"تم رفع العمل وحفظه كمسودة"):(published?"Work uploaded and published":"Work uploaded as draft")));}}/></div>}
        {project && project!=="new" && <div ref={editor} tabIndex={-1}>
          <ProjectForm key={project.id} project={project} s={s}
            categories={data.categories} categoryName={categoryName} cancel={() => setProject(null)}
            save={(form) => void manage(() => savePortfolioProject(form), () => setProject(null))} />
        </div>}
        {mediaId&&data.projects.some(p=>p.id===mediaId)&&<PortfolioUploadPanel key={mediaId} projectId={mediaId} assets={data.projects.find(p=>p.id===mediaId)!.assets} published={!!data.projects.find(p=>p.id===mediaId)!.publishedAt} locale={locale} onClose={()=>setMediaId(null)} onRefresh={async()=>{setData(await loadPortfolioManager());}}/>}
        {data.projects.length === 0 && <p className="text-sm text-neutral-400">{s.empty}</p>}
        <p className="text-xs text-neutral-400">{locale==="ar"?"الرئيسية تختار حتى 6 أعمال منشورة: الأولوية للمثبتة حسب ترتيبها، ثم تنوع البودكاست والريلز والصور، ثم أحدث الأعمال. العرض مجمّع حسب التصنيف والمقاس. اسحب المثبتة لترتيب أولوية اختيارها. الإخفاء من الرئيسية لا يلغي النشر.":"The homepage selects up to six published works: pinned priority in manual order, then podcast/reels/photography coverage, then recent work. Display is grouped by category and format. Drag pinned works to set selection priority. Hiding from home does not unpublish."}</p>
        <fieldset disabled={quickBusy}><ol className="space-y-2">
          {data.projects.map((entry, index) => <li key={entry.id}
            onDragOver={(event) => { if (drag.current) event.preventDefault(); }}
            onDrop={(event) => {
              event.preventDefault();
              const id = drag.current;
              drag.current = null;
              if (id) reorder(id, entry.id);
            }}
            className="card-frame flex flex-wrap items-center justify-between gap-3 p-3">
            <div className="flex min-w-0 items-center gap-3">
              <span title={s.drag} aria-hidden="true" draggable={!busy} className="cursor-grab select-none px-2 py-3 text-neutral-400"
                onDragStart={(event) => { drag.current = entry.id; event.dataTransfer.setData("text/plain", entry.id); }}
                onDragEnd={() => { drag.current = null; }}>⠿</span>
              <div className="min-w-0">
                <p className="break-words font-medium">{title(entry)}</p>
                <p className="text-xs text-neutral-400">
                  {entry.publishedAt ? s.live : s.draft} · {entry.hiddenFromHome?(locale==="ar"?"مخفي من الرئيسية":"Hidden from home"):entry.featured?(locale==="ar"?"مثبّت في الرئيسية":"Pinned on home"):(locale==="ar"?"عرض تلقائي":"Automatic home display")}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button className={small} aria-label={`${s.moveUp} — ${title(entry)}`} disabled={index === 0}
                onClick={() => reorder(entry.id, data.projects[index - 1].id)}>↑</button>
              <button className={small} aria-label={`${s.moveDown} — ${title(entry)}`} disabled={index === data.projects.length - 1}
                onClick={() => reorder(entry.id, data.projects[index + 1].id)}>↓</button>
              <select className={small+" bg-neutral-950"} aria-label={(locale==="ar"?"عرض العمل في الرئيسية":"Homepage visibility")+" — "+title(entry)} value={entry.hiddenFromHome?"hidden":entry.featured?"pinned":"auto"} onChange={e=>{const mode=e.target.value as "auto"|"pinned"|"hidden";void manage(()=>setPortfolioHomepage(entry.id,mode));}}><option value="auto">{locale==="ar"?"عرض تلقائي":"Auto"}</option><option value="pinned">{locale==="ar"?"تثبيت في الرئيسية":"Pin on home"}</option><option value="hidden">{locale==="ar"?"إخفاء من الرئيسية":"Hide from home"}</option></select>
              <button className={small} onClick={() => {setProject(null);setMediaId(entry.id)}}>{locale==="ar"?"رفع وإدارة الملفات":"Upload & manage files"} ({entry.assets.length})</button>
              <button className={small} onClick={() => {setMediaId(null);setProject(entry)}}>{s.edit}</button>
              <Link className={small} href={`/portfolio/${entry.slug}?preview=1`} prefetch={false} target="_blank" rel="noreferrer">{s.preview}</Link>
              <button className={small} onClick={() => void manage(() => publishPortfolioProject(entry.id, !entry.publishedAt))}>
                {entry.publishedAt ? s.unpublish : s.publish}
              </button>
              <button className={small} onClick={() => {
                if (window.confirm(s.deleteAsk)) void manage(() => deletePortfolioProject(entry.id), () => setProject(null));
              }}>{s.remove}</button>
            </div>
          </li>)}
        </ol></fieldset>
      </fieldset>
      <fieldset disabled={busy||quickBusy} className="space-y-4 border-t border-neutral-800 pt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-xl font-semibold">{s.categories}</h3>
          <button className="btn-secondary" onClick={() => setCategory("new")}>{s.newCategory}</button>
        </div>
        {category && <CategoryForm key={category === "new" ? "new" : category.id} category={category === "new" ? null : category} s={s}
          cancel={() => setCategory(null)} save={(form) => void manage(() => savePortfolioCategory({
            id: category === "new" ? undefined : category.id,
            slug: String(form.get("slug")), nameAr: String(form.get("nameAr")), nameEn: String(form.get("nameEn")),
          }), () => setCategory(null))} />}
        <ul className="space-y-2">
          {data.categories.map((entry) => <li key={entry.id} className="card-frame flex flex-wrap items-center justify-between gap-3 p-3">
            <span className="break-all text-sm">{categoryName(entry)}</span>
            <div className="flex gap-2">
              <button className={small} onClick={() => setCategory(entry)}>{s.edit}</button>
              <button className={small} onClick={() => {
                if (window.confirm(s.deleteAsk)) void manage(() => deletePortfolioCategory(entry.id), () => setCategory(null));
              }}>{s.remove}</button>
            </div>
          </li>)}
        </ul>
      </fieldset>
    </>}
  </section>;
}

function TextField({ name, label, value, required, max, dir }: {
  name: string; label: string; value?: string; required?: boolean; max: number; dir?: "ltr" | "rtl";
}) {
  return <label className="text-sm">{label}
    <input name={name} type={name === "videoUrl" ? "url" : "text"} dir={dir} maxLength={max} defaultValue={value}
      pattern={name === "slug" ? "[a-z0-9]+(?:-[a-z0-9]+)*" : undefined} required={required} className={field} />
  </label>;
}

function CategoryForm({ category, s, save, cancel }: { category: Category | null; s: Copy; save: (form: FormData) => void; cancel: () => void }) {
  return <form className="card-frame space-y-4 p-4" onSubmit={(event) => { event.preventDefault(); save(new FormData(event.currentTarget)); }}>
    <div className="grid gap-4 sm:grid-cols-2">
      <TextField name="nameEn" label={s.labelsEn} value={category?.nameEn} max={80} required dir="ltr" />
      <TextField name="nameAr" label={s.labelsAr} value={category?.nameAr} max={80} required dir="rtl" />
      <TextField name="slug" label={s.slug} value={category?.slug} max={80} required dir="ltr" />
    </div>
    <div className="flex flex-wrap gap-2">
      <button className="btn-primary">{s.saveCategory}</button>
      <button type="button" className={small} onClick={cancel}>{s.cancel}</button>
    </div>
  </form>;
}

function ProjectForm({ project, s, categories, categoryName, save, cancel }: {
  project: Project | null; s: Copy; categories: Category[]; categoryName: (entry: Category) => string;
  save: (data: FormData) => void; cancel: () => void;
}) {
  const [coverError, setCoverError] = useState(false);
  return <form className="card-frame space-y-4 p-4" onSubmit={(event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const file = form.get("cover");
    if (file instanceof File && file.size > 650 * 1024) { setCoverError(true); return; }
    setCoverError(false);
    save(form);
  }}>
    <input type="hidden" name="id" value={project?.id ?? ""} />
    <div className="grid gap-4 sm:grid-cols-2">
      <TextField name="titleEn" label={s.titleEn} value={project?.titleEn} max={120} required dir="ltr" />
      <TextField name="titleAr" label={s.titleAr} value={project?.titleAr} max={120} required dir="rtl" />
      <TextField name="slug" label={s.slug} value={project?.slug} max={80} required dir="ltr" />
      <TextField name="client" label={s.client} value={project?.client} max={120} />
      <div className="text-sm">
        <label htmlFor="portfolio-category">{s.category}</label>
        <select id="portfolio-category" name="categoryId" className={field} required defaultValue={project?.categoryId ?? ""}>
          <option value="">{s.select}</option>
          {categories.map((entry) => <option value={entry.id} key={entry.id}>{categoryName(entry)}</option>)}
        </select>
      </div>
      <div className="text-sm">
        <label htmlFor="portfolio-orientation">{s.format}</label>
        <select id="portfolio-orientation" name="orientation" className={field} defaultValue={project?.orientation ?? "landscape"}>
          <option value="landscape">{s.landscape}</option><option value="portrait">{s.portrait}</option>
        </select>
      </div>
      <TextField name="serviceEn" label={s.serviceEn} value={project?.serviceEn} max={100} dir="ltr" />
      <TextField name="serviceAr" label={s.serviceAr} value={project?.serviceAr} max={100} dir="rtl" />
      <div className="text-sm">
        <label htmlFor="portfolio-descriptionEn">{s.descriptionEn}</label>
        <textarea id="portfolio-descriptionEn" name="descriptionEn" dir="ltr"
          defaultValue={project?.descriptionEn} maxLength={3000} rows={3} className={field} />
      </div>
      <div className="text-sm">
        <label htmlFor="portfolio-descriptionAr">{s.descriptionAr}</label>
        <textarea id="portfolio-descriptionAr" name="descriptionAr" dir="rtl"
          defaultValue={project?.descriptionAr} maxLength={3000} rows={3} className={field} />
      </div>
      <TextField name="videoUrl" label={s.video} value={project?.videoUrl ?? ""} max={1000} dir="ltr" />
      <label className="text-sm">{s.cover}<input className={field} type="file" name="cover" accept="image/jpeg,image/png,image/webp" /></label>
    </div>
    <p className="text-xs text-neutral-400">{s.urlHelp} {s.help}</p>
    {coverError && <p role="alert" className="text-sm text-red-300">{s.help}</p>}
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="featured" defaultChecked={project?.featured} />{s.feature}</label>
    <div className="flex flex-wrap gap-2">
      <button className="btn-primary">{s.save}</button>
      <button type="button" className={small} onClick={cancel}>{s.cancel}</button>
    </div>
  </form>;
}
