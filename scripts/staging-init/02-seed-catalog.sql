-- Public catalog only, from the checked-out seed. Re-execution leaves existing catalog rows intact.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';
SET LOCAL search_path = public, pg_catalog;

DO $guard$
BEGIN
  IF current_database() <> 'vock_staging'
     OR session_user <> 'vock_staging_migrator'
     OR current_user <> 'vock_staging_migrator' THEN
    RAISE EXCEPTION 'Use vock_staging as vock_staging_migrator on the independently verified Neon staging project.';
  END IF;
END
$guard$;

INSERT INTO public."Set" ("id", "slug", "name", "tag", "description", "amenities", "images", "nameEn", "tagEn", "descriptionEn", "amenitiesEn", "address", "updatedAt")
VALUES
  ('staging-set-black-office', 'black-office', 'سيت المكتب الأسود', 'مودرن / بيزنس', 'مكتب خشبي بإضاءة دافئة وخلفية ستائر داكنة، مناسب لتصوير محتوى بيزنس وبورتريهات جادة.', '["اضاءة دافئة","تكييف","خلفية ستائر"]', '["/images/sets/office.jpg"]', 'Black Office Set', 'Modern / Business', 'A wooden desk with warm lighting and a dark curtain backdrop — great for business content and serious portraits.', '["Warm lighting","A/C","Curtain backdrop"]', 'VOCK STAGING — INTERNAL QA ONLY', CURRENT_TIMESTAMP),
  ('staging-set-boho-corner', 'boho-corner', 'الركن البوهيمي', 'بوهيمي / دافئ', 'كرسي بيج مريح مع رف مكرمية وسجادة طبيعية، مثالي لجلسات البورتريه الهادئة ومحتوى اللايف ستايل.', '["اضاءة طبيعية","ديكور بوهيمي","سجاد طبيعي"]', '["/images/sets/boho1.jpg","/images/sets/boho2.jpg"]', 'The Boho Corner', 'Boho / Warm', 'A cozy beige armchair with a macrame shelf and a natural rug — perfect for calm portraits and lifestyle content.', '["Natural light","Boho decor","Natural rug"]', 'VOCK STAGING — INTERNAL QA ONLY', CURRENT_TIMESTAMP),
  ('staging-set-classic-library', 'classic-library', 'مكتبة الكلاسيك', 'كلاسيك / فاخر', 'مكتبة خشب داكن بإضاءة خافتة وكرسي جلد كلاسيك، مناسب لجلسات البورتريه الفاخرة والمحتوى الأدبي.', '["اضاءة خافتة دافئة","ديكور خشبي","سجاد شرقي"]', '["/images/sets/library.jpg"]', 'Classic Library', 'Classic / Luxury', 'A dark wood library with warm dim lighting and a classic leather chair — ideal for luxury portraits and literary content.', '["Warm dim lighting","Wooden decor","Oriental rug"]', 'VOCK STAGING — INTERNAL QA ONLY', CURRENT_TIMESTAMP),
  ('staging-set-white-studio', 'white-studio', 'الاستوديو الأبيض', 'مينيمال / منتجات', 'سيكلوراما أبيض بالكامل مع إضاءة استوديو احترافية، الأنسب لتصوير المنتجات والكتالوجات والفيديو.', '["سيكلوراما أبيض","اضاءة استوديو","تحكم كامل في الإضاءة"]', '["/images/sets/white.jpg"]', 'The White Studio', 'Minimal / Products', 'A full white cyclorama with professional studio lighting — the best fit for product, catalog, and video shoots.', '["White cyclorama","Studio lighting","Full lighting control"]', 'VOCK STAGING — INTERNAL QA ONLY', CURRENT_TIMESTAMP),
  ('staging-set-vintage-room', 'vintage-room', 'غرفة الفينتاج', 'فينتاج / نوستالجيا', 'ديكور فينتاج بورق حائط وردي وتليفزيون قديم وتليفون دائري، مثالي للمحتوى النوستالجي والتصوير الفني.', '["ديكور فينتاج اصلي","اضاءة دافئة","اكسسوارات قديمة"]', '["/images/sets/vintage1.jpg","/images/sets/vintage2.jpg"]', 'The Vintage Room', 'Vintage / Nostalgic', 'Vintage decor with pink wallpaper, an old TV, and a rotary phone — perfect for nostalgic content and artistic shoots.', '["Genuine vintage decor","Warm lighting","Vintage props"]', 'VOCK STAGING — INTERNAL QA ONLY', CURRENT_TIMESTAMP),
  ('staging-set-green-podcast', 'green-podcast', 'سيت البودكاست الأخضر', 'بودكاست / محتوى', 'جدار أخضر داكن مع كرسي مريح ومعدات مايك جاهزة، مصمم خصيصًا لتسجيل البودكاست والمحتوى المرئي.', '["معدات صوت جاهزة","اضاءة اجواء","مقاعد مريحة"]', '["/images/sets/podcast.jpg"]', 'Green Podcast Set', 'Podcast / Content', 'A dark green wall with a comfortable chair and ready mic setup — purpose-built for podcast and video content.', '["Ready audio gear","Mood lighting","Comfortable seating"]', 'VOCK STAGING — INTERNAL QA ONLY', CURRENT_TIMESTAMP),
  ('staging-set-beige-lounge', 'beige-lounge', 'صالة البيج', 'مودرن / صالة', 'صالة أنتريه بيج دافئة بديكور مودرن ونباتات طبيعية، مناسبة لجلسات العائلة والمحتوى اللايف ستايل.', '["اضاءة طبيعية","نباتات طبيعية","مساحة واسعة"]', '["/images/sets/lounge.jpg"]', 'The Beige Lounge', 'Modern / Lounge', 'A warm beige living room with modern decor and real plants — great for family sessions and lifestyle content.', '["Natural light","Real plants","Spacious"]', 'VOCK STAGING — INTERNAL QA ONLY', CURRENT_TIMESTAMP)
ON CONFLICT ("slug") DO NOTHING;

INSERT INTO public."PricingCategory" ("id", "key", "label", "includes", "labelEn", "includesEn", "sortOrder")
VALUES
  ('staging-price-podcast', 'podcast', 'بودكاست', '["لوكيشن","2 كاميرا","2 عدسة","2 مايك","2 لايت (Litemons)","مصور فيديو"]', 'Podcast', '["Location","2 cameras","2 lenses","2 mics","2 lights (Litemons)","Videographer"]', 1),
  ('staging-price-reels', 'reels', 'ريلز', '["لوكيشن","1 كاميرا","1 عدسة","1 مايك","2 لايت (Litemons)","مصور فيديو","مونتاج ريل واحد مجانًا"]', 'Reels', '["Location","1 camera","1 lens","1 mic","2 lights (Litemons)","Videographer","One free reel edit"]', 2),
  ('staging-price-location', 'location', 'تأجير لوكيشن فقط', '["لوكيشن مع Soft Boxes"]', 'Location Rental Only', '["Location with Soft Boxes"]', 3)
ON CONFLICT ("key") DO NOTHING;

INSERT INTO public."PricingTier" ("id", "categoryId", "hours", "price", "original")
SELECT seed.id, category.id, seed.hours, seed.price, seed.original
FROM (VALUES
  ('staging-tier-podcast-1', 'podcast', 1, 2550, 3650),
  ('staging-tier-podcast-2', 'podcast', 2, 4900, 7000),
  ('staging-tier-podcast-4', 'podcast', 4, 9400, 13400),
  ('staging-tier-podcast-6', 'podcast', 6, 13400, 19100),
  ('staging-tier-reels-1', 'reels', 1, 1860, 2650),
  ('staging-tier-reels-2', 'reels', 2, 3480, 4950),
  ('staging-tier-reels-4', 'reels', 4, 6650, 9500),
  ('staging-tier-reels-6', 'reels', 6, 9650, 13750),
  ('staging-tier-location-1', 'location', 1, 400, 500),
  ('staging-tier-location-8', 'location', 8, 3200, 4000),
  ('staging-tier-location-12', 'location', 12, 4800, 6000),
  ('staging-tier-location-20', 'location', 20, 7000, 8000),
  ('staging-tier-location-40', 'location', 40, 12000, 16000),
  ('staging-tier-location-60', 'location', 60, 14500, 24000)
) AS seed(id, category_key, hours, price, original)
JOIN public."PricingCategory" AS category ON category."key" = seed.category_key
ON CONFLICT ("categoryId", "hours") DO NOTHING;

INSERT INTO public."PortfolioCategory" ("id", "slug", "nameEn", "nameAr", "position")
VALUES
  ('staging-portfolio-commercial', 'commercial', 'Commercial Videos', 'فيديوهات تجارية', 0),
  ('staging-portfolio-reels', 'reels', 'Reels', 'ريلز', 1),
  ('staging-portfolio-podcast', 'podcast', 'Podcast', 'بودكاست', 2),
  ('staging-portfolio-photography', 'photography', 'Photography', 'تصوير فوتوغرافي', 3)
ON CONFLICT ("slug") DO NOTHING;

COMMIT;
