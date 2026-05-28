/**
 * 初始化云数据库模板文档（集合需先在控制台手动创建）
 * 云端测试：{ "skipCreate": true }
 */
const cloud = require('wx-server-sdk');

const COLLECTION_NAMES = [
  'users', 'feeding_records', 'poop_records', 'vitamin_records',
  'sleep_records', 'growth_records', 'food_records', 'remind_tasks', 'user_state',
];

const TEMPLATE_ID = 'schema_template';

function getTemplateData(db) {
  return {
    users: { babyName: '宝宝', babyBirthDate: '2026-01-23', createdAt: db.serverDate(), updatedAt: db.serverDate() },
    feeding_records: { amountMl: 200, recordTime: db.serverDate(), createdAt: db.serverDate() },
    poop_records: { recordTime: db.serverDate(), status: '正常', createdAt: db.serverDate() },
    vitamin_records: { recordDate: '2026-01-23', vitaminType: 'D3', createdAt: db.serverDate() },
    sleep_records: { startTime: db.serverDate(), status: 'done', createdAt: db.serverDate() },
    growth_records: { recordDate: '2026-01-23', heightCm: 65, weightKg: 6.5, createdAt: db.serverDate() },
    food_records: { foodName: '米粉', recordTime: db.serverDate(), createdAt: db.serverDate() },
    remind_tasks: { type: 'feeding', triggerTime: db.serverDate(), sent: false, createdAt: db.serverDate() },
    user_state: { pendingFeeding: null, openSleepId: null, updatedAt: db.serverDate() },
  };
}

async function writeTemplate(db, name, data) {
  try {
    await db.collection(name).doc(TEMPLATE_ID).set({ data });
    return { ok: true, action: 'set' };
  } catch (e) {
    try {
      const addRes = await db.collection(name).add({ data: Object.assign({ isSchemaTemplate: true }, data) });
      return { ok: true, action: 'add', docId: addRes._id };
    } catch (e2) {
      return { ok: false, error: e2.errMsg || e2.message };
    }
  }
}

exports.main = async (event) => {
  cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
  const db = cloud.database();
  const templates = getTemplateData(db);
  const skipCreate = !!(event && event.skipCreate);
  const results = [];

  for (let i = 0; i < COLLECTION_NAMES.length; i++) {
    const name = COLLECTION_NAMES[i];
    const write = await writeTemplate(db, name, templates[name]);
    results.push({ collection: name, skipCreate, write, ok: write.ok });
  }

  const failed = results.filter((r) => !r.ok);
  return {
    success: failed.length === 0,
    message: failed.length === 0
      ? '9 个集合模板写入成功（可删除 _id=schema_template 的文档）'
      : '部分失败，请确认集合已在控制台创建',
    results,
  };
};
