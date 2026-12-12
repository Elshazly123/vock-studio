"use server";

import { Prisma } from "@prisma/client";
import {finishPortfolioUpload} from "./portfolio-asset-actions";
import sharp from "sharp";
import { z } from "zod";
import { recordId, serializable } from "./booking-rules";
import { canManagePortfolio, portfolioCategorySelect, portfolioVideo, projectOrder, projectSelect, projectVideo } from "./portfolio";
import { prisma } from "./prisma";

const slug = z.string().max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const categoryInput = z.object({ id: recordId.optional(), slug, nameEn: z.string().trim().min(1).max(80), nameAr: z.string().trim().min(1).max(80) });
const projectInput = z.object({
  id: recordId.optional(), categoryId: recordId, slug: slug.refine((value) => !["cover","media"].includes(value)),
  titleEn: z.string().trim().min(1).max(120), titleAr: z.string().trim().min(1).max(120),
  client: z.string().trim().max(120),
  descriptionEn: z.string().trim().max(3000), descriptionAr: z.string().trim().max(3000),
  serviceEn: z.string().trim().max(100), serviceAr: z.string().trim().max(100),
  orientation: z.enum(["landscape", "portrait"]), videoUrl: z.string().trim().max(1000),
  featured: z.boolean(),
});
const maxCoverBytes = 650 * 1024;
type ActionResult = { ok: true; projectId?:string } | { error: string };
const ok = { ok: true } as const;

async function authorize() {
  if (!await canManagePortfolio()) throw new Error("Portfolio access denied");
}

async function mutation(write: () => Promise<ActionResult>): Promise<ActionResult> {
  await authorize();
  try {
    return await write();
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") return { error: "This URL slug is already in use." };
      if (error.code === "P2003") return { error: "This item is still in use. Move its projects first." };
      if (error.code === "P2025") return { error: "This item no longer exists." };
      if (error.code === "P2034") return { error: "The portfolio changed. Refresh and try again." };
    }
    throw error;
  }
}

export async function loadPortfolioManager() {
  await authorize();
  const [projects, categories, settings] = await Promise.all([
    prisma.portfolioProject.findMany({ select: {...projectSelect,assets:{select:{id:true,kind:true,mime:true,readyAt:true,deletingAt:true,expectedBytes:true,uploadExpiresAt:true},orderBy:{createdAt:"asc"}}}, orderBy: [...projectOrder] }),
    prisma.portfolioCategory.findMany({ select: portfolioCategorySelect, orderBy: [{ position: "asc" }, { id: "asc" }] }),
    prisma.portfolioSettings.findUnique({ where: { id: "main" }, select: { showreelId: true } }),
  ]);
  return { projects, categories, showreelId: settings?.showreelId ?? "" };
}

export async function savePortfolioCategory(input: z.input<typeof categoryInput>): Promise<ActionResult> {
  return mutation(async () => {
    const parsed = categoryInput.safeParse(input);
    if (!parsed.success || parsed.data.slug === "all") return { error: "Enter both names and a unique lowercase URL slug." };
    const { id, ...data } = parsed.data;
    await serializable(async (tx) => {
      if (id) await tx.portfolioCategory.update({ where: { id }, data });
      else {
        const { _max } = await tx.portfolioCategory.aggregate({ _max: { position: true } });
        await tx.portfolioCategory.create({ data: { ...data, position: (_max.position ?? -1) + 1 } });
      }
    });
    return ok;
  });
}

export async function deletePortfolioCategory(id: string): Promise<ActionResult> {
  return mutation(async () => {
    if (!recordId.safeParse(id).success) return { error: "Invalid category." };
    await prisma.portfolioCategory.delete({ where: { id } });
    return ok;
  });
}

export async function savePortfolioProject(form: FormData): Promise<ActionResult> {
  return mutation(async () => {
    if (!(form instanceof FormData)) return { error: "Invalid project." };
    const { cover: file, ...fields } = Object.fromEntries(form);
    const parsed = projectInput.safeParse({ ...fields, id: fields.id || undefined, featured: fields.featured === "on" });
    if (!parsed.success) return { error: "Check both titles, category, URL slug and field lengths." };
    const { id, videoUrl, ...data } = parsed.data;
    const media = videoUrl ? portfolioVideo(videoUrl) : null;
    if (videoUrl && !media) return { error: "Use a YouTube, Vimeo or approved HTTPS MP4/WebM URL." };

    let cover: Buffer | undefined;
    if (file instanceof File && file.size > 0) {
      if (file.size > maxCoverBytes) return { error: "Choose a cover under 650 KiB." };
      try {
        const image = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 16_000_000, failOn: "warning" });
        const meta = await image.metadata();
        if (!meta.format || !["jpeg", "png", "webp"].includes(meta.format) || (meta.pages ?? 1) !== 1) {
          return { error: "Choose a still JPEG, PNG or WebP image." };
        }
        cover = await image.rotate().resize(1100, 1100, { fit: "inside", withoutEnlargement: true }).webp({ quality: 83 }).toBuffer();
        if (cover.length > maxCoverBytes) return { error: "Choose a smaller cover image." };
      } catch {
        return { error: "The cover could not be decoded. Choose a still JPEG, PNG or WebP image." };
      }
    } else if (file && !(file instanceof File)) return { error: "Invalid cover." };

    const project = await serializable(async (tx) => {
      const values = { ...data, videoUrl: media?.url ?? null };
      if (id) {
        return tx.portfolioProject.update({ where: { id }, data: {
          ...values, ...(cover ? { cover, coverVersion: { increment: 1 } } : {}),
        }, select: { id: true } });
      }
      const { _max } = await tx.portfolioProject.aggregate({ _max: { position: true } });
      return tx.portfolioProject.create({ data: {
        ...values, cover, coverVersion: cover ? 1 : 0, position: (_max.position ?? -1) + 1,
      }, select: { id: true } });
    });
    return {ok:true,projectId:project.id};
  });
}

export async function publishPortfolioProject(id: string, publish: boolean): Promise<ActionResult> {
  return mutation(async () => {
    if (!recordId.safeParse(id).success || typeof publish !== "boolean") return { error: "Invalid project." };
    if(publish){
      const pending=await prisma.portfolioAsset.findMany({where:{projectId:id,readyAt:null,deletingAt:null},select:{id:true}});
      for(const asset of pending){const result=await finishPortfolioUpload(asset.id);if("error" in result)return {error:result.error??"Unable to verify the uploaded file. Try finishing again."};}
    }
    return serializable(async (tx) => {
      const project = await tx.portfolioProject.findUnique({ where: { id }, select: { coverVersion: true, publishedAt: true, videoUrl: true,assets:{select:{id:true,readyAt:true}} } });
      if (!project) return { error: "Project not found." };
      if (publish && (!project.coverVersion || (project.videoUrl && !portfolioVideo(project.videoUrl)) || project.assets.some(a=>!a.readyAt) || (!project.assets.length && !project.videoUrl))) {
        return { error: "Add a cover and check the video URL before publishing." };
      }
      await tx.portfolioProject.update({
        where: { id }, data: { publishedAt: publish ? project.publishedAt ?? new Date() : null }, select: { id: true },
      });
      if (!publish) await tx.portfolioSettings.updateMany({ where: { showreelId: id }, data: { showreelId: null } });
      return ok;
    });
  });
}

export async function deletePortfolioProject(id: string): Promise<ActionResult> {
  return mutation(async () => {
    if (!recordId.safeParse(id).success) return { error: "Invalid project." };
    return serializable(async tx=>{
      if(await tx.portfolioAsset.count({where:{projectId:id}}))return {error:"Remove uploaded media before deleting the project."};
      await tx.portfolioProject.delete({where:{id},select:{id:true}});return ok;
    });
  });
}

export async function reorderPortfolioProjects(ids: string[]): Promise<ActionResult> {
  return mutation(async () => {
    const parsed = z.array(recordId).max(2000).safeParse(ids);
    if (!parsed.success || new Set(parsed.data).size !== parsed.data.length) return { error: "Invalid project order." };
    return serializable(async (tx) => {
      const current = await tx.portfolioProject.findMany({ select: { id: true, position: true } });
      const positions = new Map(current.map(({ id, position }) => [id, position]));
      if (positions.size !== ids.length || ids.some((id) => !positions.has(id))) {
        return { error: "The portfolio changed. Refresh and try again." };
      }
      for (const [position, id] of ids.entries()) {
        if (positions.get(id) !== position) await tx.portfolioProject.update({ where: { id }, data: { position }, select: { id: true } });
      }
      return ok;
    });
  });
}

export async function setPortfolioShowreel(id: string): Promise<ActionResult> {
  return mutation(async () => {
    if (id !== "" && !recordId.safeParse(id).success) return { error: "Invalid project." };
    return serializable(async (tx) => {
      const project = id ? await tx.portfolioProject.findUnique({ where: { id }, select: { videoUrl: true, publishedAt: true,hiddenFromHome:true,assets:{where:{readyAt:{not:null}},select:{id:true,kind:true}} } }) : null;
      if (id && (!project?.publishedAt || project.hiddenFromHome || !projectVideo(project))) {
        return { error: "Choose a published project with a valid video." };
      }
      const data = { showreelId: id || null };
      await tx.portfolioSettings.upsert({ where: { id: "main" }, create: data, update: data });
      return ok;
    });
  });
}

export async function setPortfolioHomepage(id:string,mode:"auto"|"pinned"|"hidden"):Promise<ActionResult>{
 return mutation(async()=>{
  if(!recordId.safeParse(id).success||!["auto","pinned","hidden"].includes(mode))return {error:"Invalid project."};
  return serializable(async tx=>{
   await tx.portfolioProject.update({where:{id},data:{featured:mode==="pinned",hiddenFromHome:mode==="hidden"},select:{id:true}});
   if(mode==="hidden")await tx.portfolioSettings.updateMany({where:{showreelId:id},data:{showreelId:null}});
   return ok;
  });
 });
}
