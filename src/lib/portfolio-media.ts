export type PortfolioMedia = { provider: "youtube" | "vimeo" | "hosted"; url: string };

export function parsePortfolioVideo(value: string, hostedHosts: string[]): PortfolioMedia | null {
  if (!value || value.length > 1000 || /[\s\\\u0000-\u001f\u007f]/u.test(value) || !value.startsWith("https://")) return null;
  const path = value.split(/[?#]/, 1)[0];
  if (/(?:^|\/)(?:\.|%2e){1,2}(?:\/|$)/i.test(path) || /^https:\/\/[^/]*@/i.test(path)) return null;
  let url: URL;
  try { url = new URL(value); } catch { return null; }
  if (url.username || url.password || url.port || url.hash) return null;

  const host = url.hostname;
  if (["youtube.com", "www.youtube.com", "youtu.be", "www.youtube-nocookie.com"].includes(host)) {
    const id = host === "youtu.be" ? /^\/([^/]+)\/?$/.exec(url.pathname)?.[1]
      : url.pathname === "/watch" && host !== "www.youtube-nocookie.com"
        ? url.searchParams.get("v")
        : /^\/(?:shorts|embed)\/([^/]+)\/?$/.exec(url.pathname)?.[1];
    return id && /^[\w-]{11}$/.test(id)
      ? { provider: "youtube", url: `https://www.youtube-nocookie.com/embed/${id}` } : null;
  }

  if (["vimeo.com", "www.vimeo.com", "player.vimeo.com"].includes(host)) {
    const match = /^\/(?:video\/)?(\d{1,12})(?:\/([a-fA-F0-9]{8,16}))?\/?$/.exec(url.pathname);
    if (!match) return null;
    const hash = match[2] ?? url.searchParams.get("h");
    if (hash && !/^[a-fA-F0-9]{8,16}$/.test(hash)) return null;
    return { provider: "vimeo", url: `https://player.vimeo.com/video/${match[1]}?dnt=1${hash ? "&h=" + hash : ""}` };
  }

  if (!hostedHosts.includes(host) || !/^[a-z\d-]+(?:\.[a-z\d-]+)*\.[a-z]{2,}$/i.test(host) ||
      /\.(?:local|internal|localhost|test|invalid)$/i.test(host) || url.search ||
      !/^\/[a-z0-9/._~-]+\.(?:mp4|webm)$/i.test(url.pathname)) return null;
  return { provider: "hosted", url: url.href };
}
