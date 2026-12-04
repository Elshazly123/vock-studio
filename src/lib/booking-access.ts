import { cookies } from "next/headers";
import { privateCookie, signAccess, verifyAccess } from "./auth";
import { getCurrentUser } from "./session";

const TTL = 60 * 60 * 24 * 90;

export async function grantBookingAccess(id: string) {
  (await cookies()).set(`vock_booking_${id}`, signAccess("booking", id, TTL), {
    ...privateCookie,
    path: `/book/confirm/${id}`,
    maxAge: TTL,
  });
}

export async function canAccessBooking(id: string) {
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(id)) return false;
  const token = (await cookies()).get(`vock_booking_${id}`)?.value;
  return verifyAccess("booking", token) === id || Boolean((await getCurrentUser())?.canBookings);
}
