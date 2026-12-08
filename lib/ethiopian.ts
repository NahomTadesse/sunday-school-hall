/**
 * Ethiopian calendar (Ge'ez): 12 months of 30 days + Pagume (5 days, 6 in a leap year).
 * Conversion goes through the Julian Day Number, so it is exact for any date.
 */
export interface EthDate {
  y: number;
  m: number; // 1..13
  d: number; // 1..30 (Pagume 1..5/6)
}

export const ETH_MONTHS_EN = ['Meskerem', 'Tikimt', 'Hidar', 'Tahsas', 'Tir', 'Yekatit', 'Megabit', 'Miazia', 'Ginbot', 'Sene', 'Hamle', 'Nehase', 'Pagume'];
export const ETH_MONTHS_AM = ['መስከረም', 'ጥቅምት', 'ኅዳር', 'ታኅሣሥ', 'ጥር', 'የካቲት', 'መጋቢት', 'ሚያዝያ', 'ግንቦት', 'ሰኔ', 'ሐምሌ', 'ነሐሴ', 'ጳጉሜን'];
export const ETH_WEEKDAYS_AM = ['እሁድ', 'ሰኞ', 'ማክሰኞ', 'ረቡዕ', 'ሐሙስ', 'ዓርብ', 'ቅዳሜ'];

const JD_OFFSET = 1723856;

function gregorianToJdn(y: number, m: number, d: number): number {
  const a = Math.floor((14 - m) / 12);
  const yy = y + 4800 - a;
  const mm = m + 12 * a - 3;
  return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
}

function jdnToGregorian(jdn: number): Date {
  const a = jdn + 32044;
  const b = Math.floor((4 * a + 3) / 146097);
  const c = a - Math.floor((146097 * b) / 4);
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor((1461 * d) / 4);
  const m = Math.floor((5 * e + 2) / 153);
  const day = e - Math.floor((153 * m + 2) / 5) + 1;
  const month = m + 3 - 12 * Math.floor(m / 10);
  const year = 100 * b + d - 4800 + Math.floor(m / 10);
  return new Date(year, month - 1, day);
}

export function toEthiopian(date: Date): EthDate {
  const jdn = gregorianToJdn(date.getFullYear(), date.getMonth() + 1, date.getDate());
  const r = (jdn - JD_OFFSET) % 1461;
  const n = (r % 365) + 365 * Math.floor(r / 1460);
  return {
    y: 4 * Math.floor((jdn - JD_OFFSET) / 1461) + Math.floor(r / 365) - Math.floor(r / 1460),
    m: Math.floor(n / 30) + 1,
    d: (n % 30) + 1,
  };
}

export function fromEthiopian(y: number, m: number, d: number): Date {
  const jdn = JD_OFFSET + 365 + 365 * (y - 1) + Math.floor(y / 4) + 30 * m + d - 31;
  return jdnToGregorian(jdn);
}

export const isEthLeap = (y: number) => y % 4 === 3;
export const daysInEthMonth = (y: number, m: number) => (m < 13 ? 30 : isEthLeap(y) ? 6 : 5);

export const ethMonthName = (m: number, am: boolean) => (am ? ETH_MONTHS_AM : ETH_MONTHS_EN)[m - 1];

/** "Hidar 28, 2019" / "ኅዳር 28, 2019" */
export function formatEthiopian(date: Date, am = false): string {
  const e = toEthiopian(date);
  return `${ethMonthName(e.m, am)} ${e.d}, ${e.y}`;
}

/** "Mon, Hidar 28, 2019" */
export function formatEthiopianLong(date: Date, am = false): string {
  const wd = am ? ETH_WEEKDAYS_AM[date.getDay()] : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][date.getDay()];
  return `${wd}, ${formatEthiopian(date, am)}`;
}

/** First Gregorian day of the Ethiopian month that contains `date`. */
export function startOfEthMonth(date: Date): Date {
  const e = toEthiopian(date);
  return fromEthiopian(e.y, e.m, 1);
}

/** Month `delta` months away (positive or negative), as its first Gregorian day. */
export function addEthMonths(date: Date, delta: number): Date {
  const e = toEthiopian(date);
  let m = e.m + delta;
  let y = e.y;
  while (m > 13) {
    m -= 13;
    y++;
  }
  while (m < 1) {
    m += 13;
    y--;
  }
  return fromEthiopian(y, m, 1);
}
