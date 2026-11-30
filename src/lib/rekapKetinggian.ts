import { parseOpsFeet } from '@/src/lib/aerologiValidation';
import { PibalObservation, RasonObservation } from '@/src/types/aerologi';

export interface RekapRasonDayRow {
  day: number;
  tanggal: string;
  ops00: string;
  ops12: string;
  ops00Num: number | null;
  ops12Num: number | null;
  press00: number | null;
  press12: number | null;
  jumlahOpr: number;
  jumlahTop: number;
  persenTop: number;
  lt100mb: number;
  gt100mb: number;
  persen100mb: number;
  lt30mb: number;
  gt30mb: number;
  persen30mb: number;
}

export interface RekapPibalDayRow {
  day: number;
  tanggal: string;
  ops06: string;
  ops18: string;
  ops06Num: number | null;
  ops18Num: number | null;
  jumlahOpr: number;
  jumlahTop: number;
  persenTop: number;
  gt10000ft: number;
  lt10000ft: number;
  persen10000ft: number;
  gt19000ft: number;
  lt19000ft: number;
  persen19000ft: number;
}

export function getDaysInMonth(month: number, year: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function buildMonthDates(month: number, year: number): string[] {
  const days = getDaysInMonth(month, year);
  const mm = String(month).padStart(2, '0');
  return Array.from({ length: days }, (_, idx) => {
    const dd = String(idx + 1).padStart(2, '0');
    return `${year}-${mm}-${dd}`;
  });
}

export function computeRekapRason(
  rasonList: RasonObservation[],
  month: number,
  year: number
) {
  const dates = buildMonthDates(month, year);
  const map = new Map<string, { r00?: RasonObservation; r12?: RasonObservation }>();
  const prefix = `${year}-${String(month).padStart(2, '0')}`;

  rasonList
    .filter((r) => r.tanggal.startsWith(prefix))
    .forEach((r) => {
      const cur = map.get(r.tanggal) ?? {};
      if (r.jam_utc === '00') cur.r00 = r;
      else cur.r12 = r;
      map.set(r.tanggal, cur);
    });

  const rows: RekapRasonDayRow[] = dates.map((tanggal, idx) => {
    const pair = map.get(tanggal) ?? {};
    const flights = [pair.r00, pair.r12].filter(
      (f): f is RasonObservation => Boolean(f && f.status !== 'Pending' && f.ops.trim() !== '')
    );

    const ops00 = pair.r00?.status === 'Pending' || !pair.r00?.ops ? '-' : pair.r00.ops;
    const ops12 = pair.r12?.status === 'Pending' || !pair.r12?.ops ? '-' : pair.r12.ops;
    const ops00Num = pair.r00 && pair.r00.status !== 'Pending' ? parseOpsFeet(pair.r00.ops) : null;
    const ops12Num = pair.r12 && pair.r12.status !== 'Pending' ? parseOpsFeet(pair.r12.ops) : null;

    const jumlahOpr = flights.length;
    const topFlights = flights.filter((f) => parseOpsFeet(f.ops) !== null);
    const jumlahTop = topFlights.length;
    const persenTop = jumlahOpr > 0 ? Math.round((jumlahTop / jumlahOpr) * 100) : 0;

    const lt100mb = flights.filter(
      (f) => parseOpsFeet(f.ops) !== null && f.press_akhir !== null && f.press_akhir < 100
    ).length;
    const gt100mb = Math.max(0, jumlahOpr - lt100mb);
    const persen100mb = jumlahOpr > 0 ? Math.round((lt100mb / jumlahOpr) * 100) : 0;

    const lt30mb = flights.filter(
      (f) => parseOpsFeet(f.ops) !== null && f.press_akhir !== null && f.press_akhir < 30
    ).length;
    const gt30mb = Math.max(0, jumlahOpr - lt30mb);
    const persen30mb = jumlahOpr > 0 ? Math.round((lt30mb / jumlahOpr) * 100) : 0;

    return {
      day: idx + 1,
      tanggal,
      ops00,
      ops12,
      ops00Num,
      ops12Num,
      press00: pair.r00?.press_akhir ?? null,
      press12: pair.r12?.press_akhir ?? null,
      jumlahOpr,
      jumlahTop,
      persenTop,
      lt100mb,
      gt100mb,
      persen100mb,
      lt30mb,
      gt30mb,
      persen30mb,
    };
  });

  const sumOpr = rows.reduce((s, r) => s + r.jumlahOpr, 0);
  const sumTop = rows.reduce((s, r) => s + r.jumlahTop, 0);
  const sumLt100 = rows.reduce((s, r) => s + r.lt100mb, 0);
  const sumGt100 = rows.reduce((s, r) => s + r.gt100mb, 0);
  const sumLt30 = rows.reduce((s, r) => s + r.lt30mb, 0);
  const sumGt30 = rows.reduce((s, r) => s + r.gt30mb, 0);

  return {
    rows,
    summary: {
      jumlahOpr: sumOpr,
      jumlahTop: sumTop,
      persenTop: sumOpr > 0 ? Math.round((sumTop / sumOpr) * 100) : 0,
      lt100mb: sumLt100,
      gt100mb: sumGt100,
      persen100mb: sumOpr > 0 ? Math.round((sumLt100 / sumOpr) * 100) : 0,
      lt30mb: sumLt30,
      gt30mb: sumGt30,
      persen30mb: sumOpr > 0 ? Math.round((sumLt30 / sumOpr) * 100) : 0,
    },
  };
}

export function computeRekapPibal(
  pibalList: PibalObservation[],
  month: number,
  year: number
) {
  const dates = buildMonthDates(month, year);
  const map = new Map<string, { p06?: PibalObservation; p18?: PibalObservation }>();
  const prefix = `${year}-${String(month).padStart(2, '0')}`;

  pibalList
    .filter((p) => p.tanggal.startsWith(prefix))
    .forEach((p) => {
      const cur = map.get(p.tanggal) ?? {};
      if (p.jam_utc === '06') cur.p06 = p;
      else cur.p18 = p;
      map.set(p.tanggal, cur);
    });

  const rows: RekapPibalDayRow[] = dates.map((tanggal, idx) => {
    const pair = map.get(tanggal) ?? {};
    const flights = [pair.p06, pair.p18].filter(
      (f): f is PibalObservation => Boolean(f && f.status !== 'Pending' && f.ops.trim() !== '')
    );

    const ops06 = pair.p06?.status === 'Pending' || !pair.p06?.ops ? '-' : pair.p06.ops;
    const ops18 = pair.p18?.status === 'Pending' || !pair.p18?.ops ? '-' : pair.p18.ops;
    const ops06Num = pair.p06 && pair.p06.status !== 'Pending' ? parseOpsFeet(pair.p06.ops) : null;
    const ops18Num = pair.p18 && pair.p18.status !== 'Pending' ? parseOpsFeet(pair.p18.ops) : null;

    const jumlahOpr = flights.length;
    const topFlights = flights.filter((f) => parseOpsFeet(f.ops) !== null);
    const jumlahTop = topFlights.length;
    const persenTop = jumlahOpr > 0 ? Math.round((jumlahTop / jumlahOpr) * 100) : 0;

    const gt10000ft = flights.filter((f) => {
      const ft = parseOpsFeet(f.ops);
      return ft !== null && ft >= 10000;
    }).length;
    const lt10000ft = Math.max(0, jumlahOpr - gt10000ft);
    const persen10000ft = jumlahOpr > 0 ? Math.round((gt10000ft / jumlahOpr) * 100) : 0;

    const gt19000ft = flights.filter((f) => {
      const ft = parseOpsFeet(f.ops);
      return ft !== null && ft >= 19000;
    }).length;
    const lt19000ft = Math.max(0, jumlahOpr - gt19000ft);
    const persen19000ft = jumlahOpr > 0 ? Math.round((gt19000ft / jumlahOpr) * 100) : 0;

    return {
      day: idx + 1,
      tanggal,
      ops06,
      ops18,
      ops06Num,
      ops18Num,
      jumlahOpr,
      jumlahTop,
      persenTop,
      gt10000ft,
      lt10000ft,
      persen10000ft,
      gt19000ft,
      lt19000ft,
      persen19000ft,
    };
  });

  const sumOpr = rows.reduce((s, r) => s + r.jumlahOpr, 0);
  const sumTop = rows.reduce((s, r) => s + r.jumlahTop, 0);
  const sumGt10k = rows.reduce((s, r) => s + r.gt10000ft, 0);
  const sumLt10k = rows.reduce((s, r) => s + r.lt10000ft, 0);
  const sumGt19k = rows.reduce((s, r) => s + r.gt19000ft, 0);
  const sumLt19k = rows.reduce((s, r) => s + r.lt19000ft, 0);

  return {
    rows,
    summary: {
      jumlahOpr: sumOpr,
      jumlahTop: sumTop,
      persenTop: sumOpr > 0 ? Math.round((sumTop / sumOpr) * 100) : 0,
      gt10000ft: sumGt10k,
      lt10000ft: sumLt10k,
      persen10000ft: sumOpr > 0 ? Math.round((sumGt10k / sumOpr) * 100) : 0,
      gt19000ft: sumGt19k,
      lt19000ft: sumLt19k,
      persen19000ft: sumOpr > 0 ? Math.round((sumGt19k / sumOpr) * 100) : 0,
    },
  };
}
