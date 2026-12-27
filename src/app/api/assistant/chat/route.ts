import {handleChat} from "@/lib/chat-handler";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function POST(request:Request){return handleChat(request,"customer")}
