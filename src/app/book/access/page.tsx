"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { redeemBookingAccess } from "@/lib/booking-actions";

export default function RestoreBookingPage() {
  const router = useRouter();
  const started = useRef(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const token = window.location.hash.slice(1);
    window.history.replaceState(null, "", window.location.pathname);
    if (!token) {
      setFailed(true);
      return;
    }
    redeemBookingAccess(token).then((id) => {
      if (id) router.replace(`/book/confirm/${id}`);
      else setFailed(true);
    }).catch(() => setFailed(true));
  }, [router]);

  return (
    <p className="mx-auto max-w-lg px-5 py-16 text-center">
      {failed ? "الرابط غير صالح أو منتهي. تواصل مع الاستوديو. / This link has expired or is invalid. Contact the studio."
        : "جاري فتح الحجز… / Opening your booking…"}
    </p>
  );
}
