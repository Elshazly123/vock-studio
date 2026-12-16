"use client";

import { useState } from "react";
import ContentRail from "./ContentRail";
import Image from "next/image";
import { publicCatalogUrl } from "@/lib/catalog-blob-policy";
import { t, type Locale } from "@/lib/i18n";

export default function Gallery({ images, alt, locale }: { images: string[]; alt: string; locale: Locale }) {
  const s = t(locale);
  const [active, setActive] = useState(0);
  const hasMultiple = images.length > 1;

  return (
    <div>
      <div className="relative aspect-[4/3] overflow-hidden rounded-sm border border-neutral-800">
        {images[active] && (
          <Image src={images[active]} unoptimized={publicCatalogUrl(images[active])} alt={alt} fill sizes="(max-width: 1024px) 100vw, 60vw" className="object-cover" priority={active===0} />
        )}
      </div>
      {hasMultiple ? (
        <ContentRail ar={locale==="ar"} label={alt}><div className="vock-thumbnail-row">
          {images.map((src, i) => (
            <button
              key={i}
              type="button" aria-pressed={i===active} onClick={() => setActive(i)}
              className={
                 "relative aspect-[4/3] w-24 flex-none overflow-hidden rounded-sm border sm:w-28 " +
                (i === active ? "border-orange-500" : "border-neutral-800 opacity-70 hover:opacity-100")
              }
            >
              <Image src={src} unoptimized={publicCatalogUrl(src)} alt={alt + " " + s.angle_label + " " + (i + 1)} fill sizes="(max-width: 1023px) 25vw, 15vw" className="object-cover" />
            </button>
          ))}
        </div></ContentRail>
      ) : (
        <p className="mt-3 font-mono text-[10px] text-neutral-600">{s.more_angles_soon}</p>
      )}
    </div>
  );
}
