import Image from "next/image";
import { publicCatalogUrl } from "@/lib/catalog-blob-policy";
import Link from "next/link";
import { localizeSet, type SetSummary } from "@/lib/types";
import { t, type Locale } from "@/lib/i18n";

export default function SetCard({ s, index, big, locale, choice }: { choice?:string; s: SetSummary; index: number; big?: boolean; locale: Locale }) {
  const l = localizeSet(s, locale);
  const strings = t(locale);

  return (
    <Link
      href={choice?`/book/${s.slug}${choice}`:`/sets/${s.slug}`}
      className={
        "group relative block w-full overflow-hidden rounded-sm border border-neutral-800 bg-neutral-900 transition-colors hover:border-orange-500 " +
        "aspect-[16/10]"
      }
    >
      {s.images[0] ? (
        <Image
          src={s.images[0]}
          unoptimized={publicCatalogUrl(s.images[0])}
          alt={l.name}
          fill
          sizes="(max-width: 639px) 70vw, (max-width: 1023px) 45vw, 33vw"
          className="object-cover transition-transform duration-500 ease-out group-hover:scale-105"
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-neutral-800 to-neutral-900">
          <span className="font-mono text-[10px] text-neutral-500">{strings.no_photos}</span>
        </div>
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-neutral-950 via-neutral-950/20 to-transparent" />

      <span className="absolute right-2 top-2 rounded-sm bg-black/70 px-2 py-1 font-mono text-[10px] text-orange-500">
        No. {String(index + 1).padStart(2, "0")}
      </span>
      {s.images.length > 1 && (
        <span className="absolute left-2 top-2 rounded-sm bg-black/70 px-2 py-1 font-mono text-[10px] text-neutral-300">
          {s.images.length} {strings.photos_label}
        </span>
      )}

      <div className="absolute inset-x-0 bottom-0 p-2.5 sm:p-4">
        <p className="font-mono text-[11px] uppercase tracking-wide text-orange-400">{l.tag}</p>
        <h3 className={"mt-1 font-black tracking-tight text-neutral-50 " + (big ? "text-lg" : "text-sm sm:text-lg")}>
          {l.name}
        </h3>
        <p
          className={
            "mt-0 max-h-0 overflow-hidden text-sm text-neutral-300 opacity-0 transition-all duration-300 ease-out group-hover:mt-2 group-hover:max-h-20 group-hover:opacity-100 " +
            (big ? "line-clamp-3" : "line-clamp-2")
          }
        >
          {l.description}
        </p>
      </div>
    </Link>
  );
}
