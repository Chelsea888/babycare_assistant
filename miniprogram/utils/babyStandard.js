const BABY_BIRTH_DEFAULT = '2026-01-23';

function monthsOld(birthDateStr) {
  const parts = (birthDateStr || BABY_BIRTH_DEFAULT).split('-').map(Number);
  const birth = new Date(parts[0], parts[1] - 1, parts[2]);
  const days = (Date.now() - birth) / (1000 * 60 * 60 * 24);
  return Math.max(0, Math.round((days / 30.44) * 10) / 10);
}

module.exports = { BABY_BIRTH_DEFAULT, monthsOld };
