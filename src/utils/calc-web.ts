// Web'e özgü hesaplama fonksiyonları
// Tüm sonuçlar "tahmini" olarak etiketlenir

import {
  TAX_BRACKETS,
  SGK_RATES,
  STAMP_TAX_RATE,
  getSeveranceCeiling,
  SEVERANCE_YEAR_DAYS,
  NOTICE_PERIODS,
  OVERTIME_MULTIPLIER,
  WORKING_DAYS_PER_MONTH,
  DAYS_PER_MONTH_CALCULATION,
  DAYS_PER_WEEK,
  getMinimumWage,
} from '../constants/parameters';

// Kurus hassasiyetine yuvarlama (mobil calc.ts yuvarla ile ayni)
function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * MOBIL UYGULAMAYLA AYNI MODEL (Mesai-Defterim/src/services/calc.ts).
 * Iki taraf ayrisirsa ayni girdi farkli sonuc verir; bu yuzden formuller
 * birebir ayni tutulur ve calc-web.test.ts'teki senaryo testi bunu korur.
 *
 * - SGK isci payi %15 (emeklilik+saglik %14 + issizlik %1) TAM BRUT uzerinden.
 *   Asgari ucret istisnasi SGK'da UYGULANMAZ (mevzuat boyle).
 * - Gelir vergisi tek dilim %15; matrahtan asgari ucret matrahi dusulur
 *   (asgari ucret istisnasi).
 * - Damga vergisi asgari ucreti asan kisma uygulanir.
 */

// Brüt maaştan net maaş hesapla — mobil bruttenNete ile BIREBIR ayni islem
// sirasi: ara degerler yuvarlanmaz, yalniz ciktilar yuvarlanir. (Eskiden SGK
// vergiden once yuvarlaniyordu; bu mobil ile kurusluk ayrisma yaratiyordu.)
// `date` ('YYYY-MM...'): istisnanin hangi yilin asgari ucretiyle hesaplanacagi
// (mobil bruttenNete(brut, tarih)); verilmezse en guncel yil.
export function calculateNetFromGross(
  grossIncome: number,
  date?: string
): {
  gross: number;
  sgkDeduction: number;
  incomeTax: number;
  stampTax: number;
  net: number;
} {
  // SGK isci payi %14 + issizlik %1, tam brut uzerinden
  const sgk = grossIncome * SGK_RATES.employee;
  const unemployment = grossIncome * SGK_RATES.unemployment;
  const taxableIncome = grossIncome - sgk - unemployment;

  // Gelir vergisi: tek dilim, asgari ucret matrahi istisna
  const minimumWage = getMinimumWage(date);
  const exemptBase = minimumWage * (1 - SGK_RATES.employee - SGK_RATES.unemployment);
  const incomeTax = Math.max(0, (taxableIncome - exemptBase) * TAX_BRACKETS[0]!.rate);

  // Damga vergisi: asgari ücreti aşan kısma
  const stampTax = Math.max(0, (grossIncome - minimumWage) * STAMP_TAX_RATE);

  const net = round2(grossIncome - sgk - unemployment - incomeTax - stampTax);

  return {
    gross: round2(grossIncome),
    sgkDeduction: round2(sgk + unemployment),
    incomeTax: round2(incomeTax),
    stampTax: round2(stampTax),
    net: Math.max(net, 0), // Net negatif olamaz
  };
}

// Net maaştan brüt maaş hesapla (iteratif çözüm)
export function calculateGrossFromNet(
  netIncome: number,
  date?: string
): {
  gross: number;
  sgkDeduction: number;
  incomeTax: number;
  stampTax: number;
  net: number;
} {
  // Ikili arama — MOBIL ile birebir ayni (calc.ts nettenBrute):
  // 60 adim, erken cikis YOK. Erken cikis veya farkli adim sayisi kurusluk
  // ayrisma yaratiyordu. Sonuc: neti TAM veren en kucuk kuruslu brut
  // (mobil v1.7.1; eskiden en yakina yuvarlaniyor, yarisinda net 1 kurus
  // eksik cikiyordu: 30.000 -> 29.999,99).
  let low = netIncome;
  let high = netIncome * 2.5;

  for (let i = 0; i < 60; i++) {
    const mid = (low + high) / 2;
    if (calculateNetFromGross(mid, date).net < netIncome) {
      low = mid;
    } else {
      high = mid;
    }
  }

  let gross = Math.ceil(high * 100 - 1e-6) / 100;
  while (calculateNetFromGross(gross, date).net < netIncome) {
    gross = round2(gross + 0.01);
  }
  return calculateNetFromGross(gross, date);
}

// İki 'YYYY-MM-DD' tarihi arasındaki takvim günü (saat dilimi etkisiz) — mobil gunFarki
export function daysBetween(start: string, end: string): number {
  const [sy, sm, sd] = start.split('-').map(Number);
  const [ey, em, ed] = end.split('-').map(Number);
  const startUTC = Date.UTC(sy ?? 0, (sm ?? 1) - 1, sd ?? 1);
  const endUTC = Date.UTC(ey ?? 0, (em ?? 1) - 1, ed ?? 1);
  return Math.round((endUTC - startUTC) / 86_400_000);
}

// Kıdem tazminatı hesapla — MOBIL ile ayni model (calc.ts kidemTazminati):
// brüt = min(aylık brüt, çıkış dönemi tavanı) × gün / 365; yalnız damga vergisi.
// Ara degerler yuvarlanmaz, yalniz ciktilar yuvarlanir.
export function calculateSeverance(
  entryDate: string,
  exitDate: string,
  monthlyGrossIncome: number
): {
  totalDays: number;
  entitled: boolean;
  ceiling: number;
  cappedAnnual: number;
  ceilingApplied: boolean;
  grossAmount: number;
  stampTax: number;
  netAmount: number;
} {
  const totalDays = daysBetween(entryDate, exitDate);
  const ceiling = getSeveranceCeiling(exitDate);
  const cappedAnnual = Math.min(monthlyGrossIncome, ceiling);
  const ceilingApplied = monthlyGrossIncome > ceiling;

  // İş Kanunu: en az 1 tam yıl (365 gün) çalışma şart
  if (totalDays < SEVERANCE_YEAR_DAYS) {
    return {
      totalDays,
      entitled: false,
      ceiling,
      cappedAnnual: round2(cappedAnnual),
      ceilingApplied,
      grossAmount: 0,
      stampTax: 0,
      netAmount: 0,
    };
  }

  const grossExact = cappedAnnual * (totalDays / SEVERANCE_YEAR_DAYS);
  const stampExact = grossExact * STAMP_TAX_RATE;

  return {
    totalDays,
    entitled: true,
    ceiling,
    cappedAnnual: round2(cappedAnnual),
    ceilingApplied,
    grossAmount: round2(grossExact),
    stampTax: round2(stampExact),
    netAmount: round2(grossExact - stampExact),
  };
}

// Kıdem yılına göre ihbar süresi (İş K. m.17)
export function noticeWeeksForYears(senioryYears: number): number {
  if (senioryYears < 0.5) return NOTICE_PERIODS.lessThan6Months;
  if (senioryYears < 1.5) return NOTICE_PERIODS.sixMonthsTo18Months;
  if (senioryYears < 3) return NOTICE_PERIODS.eighteenMonthsTo3Years;
  return NOTICE_PERIODS.threeYearsPlus;
}

// İhbar tazminatı hesapla — MOBIL ile ayni model (calc.ts ihbarTazminati):
// brüt = aylık brüt / 30 × 7 × hafta; gelir vergisi (%15) + damga kesilir, SGK kesilmez.
// Ara degerler yuvarlanmaz (mobil gibi), yalniz cikti yuvarlanir.
export function calculateNoticeSeverance(
  monthlyGrossIncome: number,
  senioryYears: number
): {
  noticeWeeks: number;
  weeklyRate: number;
  noticeAmount: number;
  incomeTax: number;
  stampTax: number;
  netAmount: number;
} {
  const noticeWeeks = noticeWeeksForYears(senioryYears);

  const weeklyExact = (monthlyGrossIncome / DAYS_PER_MONTH_CALCULATION) * DAYS_PER_WEEK;
  const grossExact = weeklyExact * noticeWeeks;
  const taxExact = grossExact * TAX_BRACKETS[0]!.rate;
  const stampExact = grossExact * STAMP_TAX_RATE;

  return {
    noticeWeeks,
    weeklyRate: round2(weeklyExact),
    noticeAmount: round2(grossExact),
    incomeTax: round2(taxExact),
    stampTax: round2(stampExact),
    netAmount: round2(grossExact - taxExact - stampExact),
  };
}

/**
 * Saat (ondalik) → bir sonraki yarim saate yukari yuvarlanmis saat.
 * 2,2 → 2,5; 2,5 → 2,5; 2,6 → 3; 0 → 0. Mobil calc.ts ile ayni kural.
 */
export function yarimSaateYuvarla(saat: number): number {
  const dakika = Math.round(saat * 60);
  if (dakika <= 0) return 0;
  return (Math.ceil(dakika / 30) * 30) / 60;
}

// Fazla mesai ücreti hesapla
export function calculateOvertime(
  monthlyGrossIncome: number,
  overtimeHours: number
): {
  hourlyRate: number;
  grossAmount: number;
  stampTax: number;
  netAmount: number;
} {
  // Saatlik ücret = aylık brüt / 225.
  // DIKKAT: tutar hesaplanirken YUVARLANMAMIS saatlik kullanilir; onceden
  // yuvarlanmis deger carpiliyordu ve mobil ile kurusluk fark cikiyordu.
  const hourlyExact = monthlyGrossIncome / WORKING_DAYS_PER_MONTH;
  const hourlyRate = Math.round(hourlyExact * 100) / 100;

  // Fazla Calisma Yonetmeligi m.5/2: yarim saatten az sureler yarim saat,
  // yarim saati asan sureler bir saat sayilir (mobil: calc.ts yarimSaateYuvarla).
  const hesapSaat = yarimSaateYuvarla(overtimeHours);

  // Fazla mesai ücreti = saatlik × saat × 1.5
  const grossAmount = Math.round(hourlyExact * hesapSaat * OVERTIME_MULTIPLIER * 100) / 100;

  // Damga vergisi
  const stampTax = Math.round(grossAmount * STAMP_TAX_RATE * 100) / 100;

  // Net
  const netAmount = Math.round((grossAmount - stampTax) * 100) / 100;

  return {
    hourlyRate,
    grossAmount,
    stampTax,
    netAmount,
  };
}

// Resmi tatil mesaisi ücreti hesapla
export function calculatePublicHolidayWork(
  monthlyGrossIncome: number,
  daysWorked: number
): {
  dailyRate: number;
  grossAmount: number;
  stampTax: number;
  netAmount: number;
} {
  // Günlük ücret = aylık brüt / 30 (yuvarlanmamis deger carpilir — mobil ile ayni)
  const dailyExact = monthlyGrossIncome / DAYS_PER_MONTH_CALCULATION;
  const dailyRate = Math.round(dailyExact * 100) / 100;

  // Resmi tatilde çalışma = günlük × gün sayısı (ek ödeme)
  const grossAmount = Math.round(dailyExact * daysWorked * 100) / 100;

  // Damga vergisi
  const stampTax = Math.round(grossAmount * STAMP_TAX_RATE * 100) / 100;

  // Net
  const netAmount = Math.round((grossAmount - stampTax) * 100) / 100;

  return {
    dailyRate,
    grossAmount,
    stampTax,
    netAmount,
  };
}

// Ek ödemenin (fazla mesai, resmi tatil) tam kesintilerle yaklaşık neti.
// Mobil özet ekranı "yaklaşık net" satırını bruttenNete(maaş + ilaveler) ile
// gösterir; web yalnız ilaveyi hesapladığı için aynı modelle ilavenin nete
// katkısını verir: net(maaş + ilave) − net(maaş).
export function calculateExtraPayNet(
  monthlyGrossIncome: number,
  extraGross: number,
  date?: string
): number {
  if (extraGross <= 0) return 0;
  const withExtra = calculateNetFromGross(monthlyGrossIncome + extraGross, date).net;
  const without = calculateNetFromGross(monthlyGrossIncome, date).net;
  return round2(withExtra - without);
}

// Format para (₺ cinsinden)
export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('tr-TR', {
    style: 'currency',
    currency: 'TRY',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}
