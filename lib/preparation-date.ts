// These functions have no I/O. Forecasts are never payment or printer commands.
export function preparationDate(now: Date, holidays: readonly string[], cutoffHour = 24) {
  const local = new Intl.DateTimeFormat("sv-SE", {
    timeZone:"Asia/Tbilisi",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",hourCycle:"h23",
  }).formatToParts(now);
  const pick = (key:string) => Number(local.find(p=>p.type===key)?.value);
  const date = new Date(Date.UTC(pick("year"),pick("month")-1,pick("day"),19,59,59));
  let left = 3 + Number(pick("hour") >= cutoffHour);
  for (let i=0;i<366;i++) {
    date.setUTCDate(date.getUTCDate()+1);
    if (date.getUTCDay() % 6 && !holidays.includes(date.toISOString().slice(0,10)) && --left===0) return date;
  }
  throw new Error("CALENDAR_INCOMPLETE");
}
