/** 数据库写入辅助：统一时间字段、避免非法 null 更新 */

/** 仅 update 时使用 _.remove() 删除字段；add 时跳过 null 字段 */
function buildStatePatch(patch, _, forUpdate) {
  const data = {};
  Object.keys(patch || {}).forEach((key) => {
    const val = patch[key];
    if (val === null || val === undefined) {
      if (forUpdate) data[key] = _.remove();
    } else {
      data[key] = val;
    }
  });
  return data;
}

function filterByRange(list, field, start, end) {
  const s = start.getTime();
  const e = end.getTime();
  return (list || []).filter((row) => {
    if (!row || row[field] == null) return false;
    const t = new Date(row[field]).getTime();
    return !Number.isNaN(t) && t >= s && t < e;
  });
}

module.exports = { buildStatePatch, filterByRange };
