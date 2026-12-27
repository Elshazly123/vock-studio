"use client";
import {usePathname} from "next/navigation";
import ChatWidget from "./ChatWidget";
export default function AssistantLink({ar}:{ar:boolean}){const p=usePathname();if(!p||/^\/(?:ar\/)?(?:admin|assistant|book|quote|hours|portfolio\/upload)(?:\/|$)/.test(p))return null;return <ChatWidget ar={ar}/>}
