import {
  DataCompletenessStatus,
  ObservationStatus,
  PibalObservation,
  RasonObservation,
} from '@/src/types/aerologi';

export interface RowValidationDetail {
  cellErrors: Record<string, string>;
  cellWarnings: Record<string, string>;
  errorMessages: string[];
  warningMessages: string[];
  hasMissingRequired: boolean;
  status: ObservationStatus;
  status_data: DataCompletenessStatus;
}

const TIME_DOT_REGEX = /^([01]\d|2[0-3])\.[0-5]\d\.[0-5]\d$/;
const SEVEN_DIGIT_REGEX = /^\d{7}$/;

export function isValidTimeDot(value: string): boolean {
  return TIME_DOT_REGEX.test(value.trim());
}

export function isValidOpsValue(value: string): boolean {
  const v = value.trim().toUpperCase();
  if (!v) return false;
  if (v === 'NIL') return true;
  return /^\d+$/.test(v);
}

export function parseOpsFeet(ops: string): number | null {
  const v = ops.trim().toUpperCase();
  if (!v || v === 'NIL') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export function isValidNoTr(noTr: string): boolean {
  return SEVEN_DIGIT_REGEX.test(noTr.trim());
}

export function validateRasonRow(
  row: Omit<RasonObservation, 'id'> & { id?: string },
  existingRows: RasonObservation[],
  excludeId?: string
): RowValidationDetail {
  const cellErrors: Record<string, string> = {};
  const cellWarnings: Record<string, string> = {};
  const errorMessages: string[] = [];
  const warningMessages: string[] = [];

  const addError = (field: string, msg: string) => {
    cellErrors[field] = msg;
    if (!errorMessages.includes(msg)) errorMessages.push(msg);
  };
  const addWarning = (field: string, msg: string) => {
    cellWarnings[field] = msg;
    if (!warningMessages.includes(msg)) warningMessages.push(msg);
  };

  if (!row.tanggal) {
    addError('tanggal', 'TGL wajib diisi.');
  }
  if (row.jam_utc !== '00' && row.jam_utc !== '12') {
    addError('jam_utc', 'JAM RASON hanya boleh 00 atau 12.');
  }

  const opsNorm = (row.ops ?? '').trim().toUpperCase();
  const isNil = opsNorm === 'NIL';

  // Cek kelengkapan kolom wajib
  const missingFields: string[] = [];
  if (!row.tab_pab.trim()) missingFields.push('tab_pab');
  if (!row.tcd_pcd.trim()) missingFields.push('tcd_pcd');
  if (row.pressure === null || Number.isNaN(row.pressure)) missingFields.push('pressure');
  if (row.bk === null || Number.isNaN(row.bk)) missingFields.push('bk');
  if (row.bb === null || Number.isNaN(row.bb)) missingFields.push('bb');
  if (row.rh === null || Number.isNaN(row.rh)) missingFields.push('rh');
  if (row.arah_angin === null || Number.isNaN(row.arah_angin)) missingFields.push('arah_angin');
  if (row.kecepatan_angin === null || Number.isNaN(row.kecepatan_angin)) missingFields.push('kecepatan_angin');
  if (!row.present_weather.trim()) missingFields.push('present_weather');
  if (row.frek === null || Number.isNaN(row.frek)) missingFields.push('frek');
  if (!opsNorm) missingFields.push('ops');
  if (!isNil && (row.press_akhir === null || Number.isNaN(row.press_akhir))) {
    missingFields.push('press_akhir');
  }
  if (!row.no_tr.trim()) missingFields.push('no_tr');
  if (!row.petugas.trim()) missingFields.push('petugas');

  // Format waktu jj.mm.dd
  if (row.tab_pab.trim() && !isValidTimeDot(row.tab_pab)) {
    addError('tab_pab', 'TAB/PAB harus berformat jj.mm.dd (mis. 01.23.00).');
  }
  if (row.tcd_pcd.trim() && !isValidTimeDot(row.tcd_pcd)) {
    addError('tcd_pcd', 'TCD/PCD harus berformat jj.mm.dd (mis. 01.23.00).');
  }

  // Angka bulat >= 0
  if (row.b_putih < 0 || !Number.isInteger(row.b_putih)) {
    addError('b_putih', 'B. PUTIH harus angka bulat 0 atau lebih.');
  }
  if (row.trf < 0 || !Number.isInteger(row.trf)) {
    addError('trf', 'TRF harus angka bulat 0 atau lebih.');
  }
  if (row.parasut < 0 || !Number.isInteger(row.parasut)) {
    addError('parasut', 'PARASUT harus angka bulat 0 atau lebih.');
  }

  // Rentang meteorologi
  if (row.pressure !== null && !Number.isNaN(row.pressure)) {
    if (row.pressure < 900 || row.pressure > 1100) {
      addError('pressure', 'TEKANAN harus berada pada rentang 900–1100 hPa.');
    }
  }
  if (row.rh !== null && !Number.isNaN(row.rh)) {
    if (row.rh < 0 || row.rh > 100) {
      addError('rh', 'RH harus berada pada rentang 0–100%.');
    }
  }
  if (row.arah_angin !== null && !Number.isNaN(row.arah_angin)) {
    if (row.arah_angin < 0 || row.arah_angin > 360) {
      addError('arah_angin', 'ARAH angin harus berada pada rentang 0–360°.');
    }
  }
  if (
    row.bk !== null &&
    row.bb !== null &&
    !Number.isNaN(row.bk) &&
    !Number.isNaN(row.bb) &&
    row.bb > row.bk
  ) {
    addWarning('bb', 'BB tidak boleh lebih besar dari BK.');
  }

  // OPS s/d & Press akhir
  if (opsNorm && !isValidOpsValue(opsNorm)) {
    addError('ops', 'OPS s/d harus berupa angka bulat (ft) atau NIL.');
  }
  if (!isNil && row.press_akhir !== null && row.press_akhir > 100) {
    addWarning('press_akhir', 'Press akhir > 100 hPa (balon pecah dini / <100mb).');
  }

  // NO TR 7 digit & unik di seluruh data
  const noTrTrim = row.no_tr.trim();
  if (noTrTrim) {
    if (!isValidNoTr(noTrTrim)) {
      addError('no_tr', 'NO TR harus berupa tepat 7 digit angka.');
    } else {
      const duplicate = existingRows.find(
        (item) => item.id !== excludeId && item.no_tr.trim() === noTrTrim
      );
      if (duplicate) {
        addError('no_tr', 'NO TRANSMITER SUDAH ADA, CEK LAGI.');
      }
    }
  }

  const hasMissingRequired = missingFields.length > 0;
  let status: ObservationStatus;
  if (isNil || errorMessages.length > 0) {
    status = 'Trouble';
  } else if (hasMissingRequired) {
    status = 'Pending';
  } else {
    status = 'Completed';
  }

  const status_data: DataCompletenessStatus =
    !hasMissingRequired && errorMessages.length === 0 ? 'Lengkap' : 'Belum Lengkap';

  return {
    cellErrors,
    cellWarnings,
    errorMessages,
    warningMessages,
    hasMissingRequired,
    status,
    status_data,
  };
}

export function validatePibalRow(
  row: Omit<PibalObservation, 'id'>
): RowValidationDetail {
  const cellErrors: Record<string, string> = {};
  const cellWarnings: Record<string, string> = {};
  const errorMessages: string[] = [];
  const warningMessages: string[] = [];

  const addError = (field: string, msg: string) => {
    cellErrors[field] = msg;
    if (!errorMessages.includes(msg)) errorMessages.push(msg);
  };

  if (!row.tanggal) {
    addError('tanggal', 'TGL wajib diisi.');
  }
  if (row.jam_utc !== '06' && row.jam_utc !== '18') {
    addError('jam_utc', 'JAM PIBAL hanya boleh 06 atau 18.');
  }

  if (row.b_merah < 0 || !Number.isInteger(row.b_merah)) {
    addError('b_merah', 'B.MERAH harus angka bulat 0 atau lebih.');
  }
  if (row.lampion < 0 || !Number.isInteger(row.lampion)) {
    addError('lampion', 'LAMPION harus angka bulat 0 atau lebih.');
  }

  const opsNorm = (row.ops ?? '').trim().toUpperCase();
  const isNil = opsNorm === 'NIL';

  if (opsNorm && !isValidOpsValue(opsNorm)) {
    addError('ops', 'OPS s/d harus berupa angka bulat (ft) atau NIL.');
  }
  if (row.bmkg_soft.trim() && !isValidTimeDot(row.bmkg_soft)) {
    addError('bmkg_soft', 'BMKG Soft harus berformat jj.mm.dd (mis. 06.05.00).');
  }

  const missingFields: string[] = [];
  if (!opsNorm) missingFields.push('ops');
  if (!row.ket_kode.trim()) missingFields.push('ket_kode');
  if (!row.bmkg_soft.trim()) missingFields.push('bmkg_soft');
  if (!row.petugas.trim()) missingFields.push('petugas');

  const hasMissingRequired = missingFields.length > 0;
  let status: ObservationStatus;
  if (isNil || errorMessages.length > 0) {
    status = 'Trouble';
  } else if (hasMissingRequired) {
    status = 'Pending';
  } else {
    status = 'Completed';
  }

  const status_data: DataCompletenessStatus =
    !hasMissingRequired && errorMessages.length === 0 ? 'Lengkap' : 'Belum Lengkap';

  return {
    cellErrors,
    cellWarnings,
    errorMessages,
    warningMessages,
    hasMissingRequired,
    status,
    status_data,
  };
}
