const COLLECTION_NAMES = [
  'users', 'feeding_records', 'poop_records', 'vitamin_records',
  'sleep_records', 'growth_records', 'food_records', 'remind_tasks', 'user_state',
];

function extractErrCode(err) {
  if (!err) return null;
  if (typeof err.errCode === 'number') return err.errCode;
  const msg = err.errMsg || err.message || String(err);
  const m = msg.match(/-50200[0-9]/);
  return m ? parseInt(m[0], 10) : null;
}

function formatDbError(err) {
  const code = extractErrCode(err);
  const msg = (err && (err.errMsg || err.message)) || String(err);
  if (code === -502005 || /collection not exist|集合不存在/i.test(msg)) {
    return '数据库集合不存在。请在云开发控制台创建全部 9 个集合，权限设为「仅管理端可读写」。';
  }
  if (code === -502003) return '数据库无权限。请将集合权限设为「仅管理端可读写」。';
  if (code === -502001) {
    return '数据库请求失败(502001)。请检查：① 9个集合权限为「仅管理端可读写」；② 云环境为 cloud1-d7gmlhipx4c26e559；③ 重新部署 baby_service 后，云端测试 {"action":"dbTest"}';
  }
  return msg;
}

async function checkCollections(db) {
  const results = await Promise.all(COLLECTION_NAMES.map(async (name) => {
    try {
      await db.collection(name).limit(1).get();
      return { name, ok: true };
    } catch (err) {
      return {
        name,
        ok: false,
        missing: extractErrCode(err) === -502005,
        message: err.errMsg || err.message,
      };
    }
  }));
  const missing = results.filter((r) => !r.ok && r.missing).map((r) => r.name);
  const errors = results.filter((r) => !r.ok && !r.missing).map((r) => ({ collection: r.name, message: r.message }));
  return { ok: missing.length === 0 && errors.length === 0, missing, errors, total: COLLECTION_NAMES.length };
}

module.exports = { COLLECTION_NAMES, formatDbError, checkCollections, extractErrCode };
