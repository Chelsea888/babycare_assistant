/** 月龄标准与 WHO 50th 百分位参考（0-12 月简化） */
const BABY_BIRTH_DEFAULT = '2026-01-23';

const AGE_STANDARDS = [
  { minM: 0, maxM: 1, milk: [600, 800], poop: [2, 5], sleep: [16, 18], feedInterval: [2, 3] },
  { minM: 1, maxM: 3, milk: [800, 1000], poop: [2, 4], sleep: [15, 17], feedInterval: [2.5, 4] },
  { minM: 3, maxM: 6, milk: [1000, 1200], poop: [1, 3], sleep: [14, 16], feedInterval: [3, 4] },
  { minM: 6, maxM: 12, milk: [1000, 1200], poop: [1, 2], sleep: [13, 15], feedInterval: [3, 4] },
  { minM: 12, maxM: 999, milk: [800, 1000], poop: [1, 2], sleep: [12, 14], feedInterval: [4, 5] },
];

/** WHO 男孩体重 50th 百分位 kg（月龄 0-12） */
const WHO_WEIGHT_BOY_P50 = [
  { month: 0, kg: 3.3 },
  { month: 1, kg: 4.5 },
  { month: 2, kg: 5.6 },
  { month: 3, kg: 6.4 },
  { month: 4, kg: 7.0 },
  { month: 5, kg: 7.5 },
  { month: 6, kg: 7.9 },
  { month: 7, kg: 8.3 },
  { month: 8, kg: 8.6 },
  { month: 9, kg: 8.9 },
  { month: 10, kg: 9.2 },
  { month: 11, kg: 9.4 },
  { month: 12, kg: 9.6 },
];

/** WHO 男孩身长 50th 百分位 cm */
const WHO_HEIGHT_BOY_P50 = [
  { month: 0, cm: 49.9 },
  { month: 1, cm: 54.7 },
  { month: 2, cm: 58.4 },
  { month: 3, cm: 61.4 },
  { month: 4, cm: 63.9 },
  { month: 5, cm: 65.9 },
  { month: 6, cm: 67.6 },
  { month: 7, cm: 69.2 },
  { month: 8, cm: 70.6 },
  { month: 9, cm: 72.0 },
  { month: 10, cm: 73.3 },
  { month: 11, cm: 74.5 },
  { month: 12, cm: 75.7 },
];

function parseDate(str) {
  const [y, m, d] = (str || BABY_BIRTH_DEFAULT).split('-').map(Number);
  return new Date(y, m - 1, d);
}

function monthsOld(birthDateStr, onDate) {
  const birth = parseDate(birthDateStr);
  const on = onDate || new Date();
  const days = (on - birth) / (1000 * 60 * 60 * 24);
  return Math.max(0, days / 30.44);
}

function getStandard(birthDateStr, onDate) {
  const m = monthsOld(birthDateStr, onDate);
  for (let i = 0; i < AGE_STANDARDS.length; i++) {
    const s = AGE_STANDARDS[i];
    if (m >= s.minM && m < s.maxM) return { ...s, months: m };
  }
  return { ...AGE_STANDARDS[AGE_STANDARDS.length - 1], months: m };
}

function statusInRange(value, low, high) {
  if (value < low) return { label: '偏低', ok: false };
  if (value > high) return { label: '偏高', ok: false };
  return { label: '正常', ok: true };
}

function solidFoodEnabled(birthDateStr, onDate) {
  return monthsOld(birthDateStr, onDate) >= 6;
}

function interpolateWHO(table, month) {
  const idx = Math.min(Math.floor(month), table.length - 2);
  const a = table[idx];
  const b = table[idx + 1] || a;
  const t = month - idx;
  const valA = a.kg !== undefined ? a.kg : a.cm;
  const valB = b.kg !== undefined ? b.kg : b.cm;
  return valA + (valB - valA) * t;
}

function evaluateGrowth(birthDateStr, heightCm, weightKg) {
  const m = monthsOld(birthDateStr);
  const refW = interpolateWHO(WHO_WEIGHT_BOY_P50, m);
  const refH = interpolateWHO(WHO_HEIGHT_BOY_P50, m);
  const parts = [];
  let ok = true;
  if (weightKg != null) {
    const ratio = weightKg / refW;
    let wStatus = '正常';
    if (ratio < 0.9) { wStatus = '偏轻'; ok = false; }
    else if (ratio > 1.1) { wStatus = '偏重'; ok = false; }
    parts.push(`体重${weightKg}kg，参考约${refW.toFixed(1)}kg，${wStatus}`);
  }
  if (heightCm != null) {
    const ratio = heightCm / refH;
    let hStatus = '正常';
    if (ratio < 0.97) { hStatus = '偏矮'; ok = false; }
    else if (ratio > 1.03) { hStatus = '偏高'; ok = false; }
    parts.push(`身高${heightCm}cm，参考约${refH.toFixed(1)}cm，${hStatus}`);
  }
  return {
    ok,
    summary: parts.join('；') || '已记录生长数据',
    refWeight: refW,
    refHeight: refH,
    month: m,
  };
}

function todayStr(d) {
  const x = d || new Date();
  const y = x.getFullYear();
  const m = String(x.getMonth() + 1).padStart(2, '0');
  const day = String(x.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function dayRange(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const start = new Date(y, m - 1, d, 0, 0, 0, 0);
  const end = new Date(y, m - 1, d + 1, 0, 0, 0, 0);
  return { start, end };
}

module.exports = {
  BABY_BIRTH_DEFAULT,
  AGE_STANDARDS,
  WHO_WEIGHT_BOY_P50,
  WHO_HEIGHT_BOY_P50,
  monthsOld,
  getStandard,
  statusInRange,
  solidFoodEnabled,
  evaluateGrowth,
  todayStr,
  dayRange,
  parseDate,
};
