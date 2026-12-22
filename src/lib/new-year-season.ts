// Cairo is UTC+02:00 during this seasonal event.
// End is exclusive: all of January 3 remains part of the celebration.
export const NEW_YEAR_2027_START=Date.parse("2026-12-22T00:00:00+02:00");
export const NEW_YEAR_2027_END=Date.parse("2027-01-04T00:00:00+02:00");
export function newYear2027Active(now:number,preview=false,override?:string|string[]){
 if(preview&&override==="2027")return true;
 if(preview&&override==="off")return false;
 return Number.isFinite(now)&&now>=NEW_YEAR_2027_START&&now<NEW_YEAR_2027_END;
}
