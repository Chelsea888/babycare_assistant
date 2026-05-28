const cloud = require('wx-server-sdk');
const standards = require('./lib/standards');
const dbError = require('./lib/dbError');
const { buildStatePatch, filterByRange } = require('./lib/dbHelper');
const { runFeatureTests } = require('./lib/featureTests');

/** 与 miniprogram/config/env.js 保持一致 */
const CLOUD_ENV_ID = process.env.TCB_ENV || 'cloud1-d7gmlhipx4c26e559';

cloud.init({ env: CLOUD_ENV_ID });
const db = cloud.database();
const _ = db.command;

const COL = {
  users: 'users',
  feeding: 'feeding_records',
  poop: 'poop_records',
  vitamin: 'vitamin_records',
  sleep: 'sleep_records',
  growth: 'growth_records',
  food: 'food_records',
  state: 'user_state',
  remind: 'remind_tasks',
};

async function ensureUser(openid) {
  const res = await db.collection(COL.users).where({ _openid: openid }).limit(1).get();
  if (res.data.length) return res.data[0];
  const doc = {
    _openid: openid,
    babyName: '宝宝',
    babyBirthDate: standards.BABY_BIRTH_DEFAULT,
    createdAt: db.serverDate(),
    updatedAt: db.serverDate(),
  };
  const add = await db.collection(COL.users).add({ data: doc });
  return { _id: add._id, ...doc };
}

async function getUserState(openid) {
  const res = await db.collection(COL.state).where({ _openid: openid }).limit(1).get();
  return res.data[0] || null;
}

async function setUserState(openid, patch) {
  const existing = await getUserState(openid);
  if (existing) {
    const data = Object.assign(
      buildStatePatch(patch, _, true),
      { _openid: openid, updatedAt: db.serverDate() },
    );
    await db.collection(COL.state).doc(existing._id).update({ data });
    return Object.assign({}, existing, data);
  }
  const data = Object.assign(
    buildStatePatch(patch, _, false),
    { _openid: openid, updatedAt: db.serverDate() },
  );
  const add = await db.collection(COL.state).add({ data });
  return Object.assign({ _id: add._id }, data);
}

function getPendingFeeding(state) {
  if (!state) return null;
  if (state.pendingFeeding && state.pendingFeeding.recordId) {
    return state.pendingFeeding;
  }
  if (state.pendingFeedingRecordId) {
    return {
      recordId: state.pendingFeedingRecordId,
      amountMl: state.pendingFeedingAmountMl,
    };
  }
  return null;
}

function formatTime(d) {
  const h = String(d.getHours()).padStart(2, '0');
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

function sortByTimeDesc(list, field) {
  return list.slice().sort((a, b) => new Date(b[field]) - new Date(a[field]));
}

async function recordFeeding(openid, user, slots) {
  const amountMl = slots.amountMl || 0;
  if (amountMl <= 0) {
    return {
      reply: '请告诉我宝宝吃了多少毫升奶，例如：宝宝吃了200毫升奶',
      needFollowup: true,
      followupType: 'feeding_amount',
      intent: 'feeding',
    };
  }
  const add = await db.collection(COL.feeding).add({
    data: {
      _openid: openid,
      amountMl,
      recordTime: db.serverDate(),
      createdAt: db.serverDate(),
    },
  });
  await setUserState(openid, {
    pendingFeedingRecordId: add._id,
    pendingFeedingAmountMl: amountMl,
    pendingFeeding: null,
  });
  const std = standards.getStandard(user.babyBirthDate);
  return {
    reply: `已记录${amountMl}ml奶，请告诉我下一次吃奶在几小时以后（建议${std.feedInterval[0]}-${std.feedInterval[1]}小时）`,
    intent: 'feeding',
    needFollowup: true,
    followupType: 'feeding_interval',
    data: { recordId: add._id, amountMl },
  };
}

async function completeFeedingInterval(openid, user, intervalHours) {
  const hours = Number(intervalHours);
  if (!hours || hours <= 0 || hours > 24) {
    return { reply: '请说出间隔小时数，例如：3.5小时', intent: 'feeding_interval', needFollowup: true };
  }
  const state = await getUserState(openid);
  const pending = getPendingFeeding(state);
  if (!pending || !pending.recordId) {
    return { reply: '请先记录一次吃奶', intent: 'feeding' };
  }
  const nextTime = new Date(Date.now() + hours * 3600000);
  await db.collection(COL.feeding).doc(pending.recordId).update({
    data: { intervalHours: hours, nextFeedingTime: nextTime },
  });
  await db.collection(COL.remind).add({
    data: {
      _openid: openid,
      type: 'feeding',
      triggerTime: nextTime,
      sent: false,
      message: `该给宝宝吃奶啦（上次 ${pending.amountMl}ml）`,
      amountMl: pending.amountMl,
      createdAt: db.serverDate(),
    },
  });
  await setUserState(openid, {
    pendingFeeding: null,
    pendingFeedingRecordId: null,
    pendingFeedingAmountMl: null,
  });
  return {
    reply: `下一次吃奶时间是${formatTime(nextTime)}，已设置提醒`,
    intent: 'feeding_interval',
    data: { nextFeedingTime: nextTime.toISOString(), intervalHours: hours },
  };
}

async function recordPoop(openid, slots) {
  const now = new Date();
  const status = slots.status || '正常';
  await db.collection(COL.poop).add({
    data: { _openid: openid, recordTime: db.serverDate(), status, createdAt: db.serverDate() },
  });
  const extra = status !== '正常' ? `，性状：${status}` : '';
  return { reply: `已记录便便，时间是${formatTime(now)}${extra}`, intent: 'poop' };
}

async function recordVitamin(openid, slots) {
  const today = standards.todayStr();
  const existing = await db.collection(COL.vitamin).where({ _openid: openid, recordDate: today }).limit(1).get();
  if (existing.data.length) return { reply: '今天已经记录过维生素了', intent: 'vitamin_record' };
  const vitaminType = slots.vitaminType || 'D3';
  await db.collection(COL.vitamin).add({
    data: { _openid: openid, recordDate: today, vitaminType, createdAt: db.serverDate() },
  });
  const tomorrow = vitaminType === 'D3' ? 'AD' : 'D3';
  return { reply: `已记录今天吃${vitaminType}，明天应该吃${tomorrow}`, intent: 'vitamin_record' };
}

async function queryVitamin(openid) {
  const today = standards.todayStr();
  const rec = await db.collection(COL.vitamin).where({ _openid: openid, recordDate: today }).limit(1).get();
  if (rec.data.length) {
    return { reply: `今天已经吃了${rec.data[0].vitaminType}`, intent: 'vitamin_query' };
  }
  const y = new Date();
  y.setDate(y.getDate() - 1);
  const prev = await db.collection(COL.vitamin).where({ _openid: openid, recordDate: standards.todayStr(y) }).limit(1).get();
  const should = prev.data.length ? (prev.data[0].vitaminType === 'D3' ? 'AD' : 'D3') : 'D3';
  return { reply: `今天应该吃${should}`, intent: 'vitamin_query', data: { shouldTake: should } };
}

async function sleepStart(openid) {
  const open = await db.collection(COL.sleep).where({ _openid: openid, status: 'ongoing' }).limit(1).get();
  if (open.data.length) return { reply: '宝宝已经在睡眠中', intent: 'sleep_start' };
  const now = new Date();
  const add = await db.collection(COL.sleep).add({
    data: { _openid: openid, startTime: db.serverDate(), status: 'ongoing', createdAt: db.serverDate() },
  });
  await setUserState(openid, { openSleepId: add._id });
  return { reply: `已记录睡眠开始 ${formatTime(now)}`, intent: 'sleep_start' };
}

async function sleepEnd(openid) {
  const open = await db.collection(COL.sleep).where({ _openid: openid, status: 'ongoing' }).limit(20).get();
  const ongoing = sortByTimeDesc(open.data, 'startTime');
  if (!ongoing.length) return { reply: '没有找到进行中的睡眠', intent: 'sleep_end' };
  const rec = ongoing[0];
  const now = new Date();
  const mins = Math.round((now - new Date(rec.startTime)) / 60000);
  await db.collection(COL.sleep).doc(rec._id).update({
    data: { endTime: db.serverDate(), durationMinutes: mins, status: 'done' },
  });
  await setUserState(openid, { openSleepId: null });
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const dur = h > 0 ? `${h}小时${m}分钟` : `${m}分钟`;
  return { reply: `宝宝睡了${dur}`, intent: 'sleep_end', data: { durationMinutes: mins } };
}

async function recordGrowth(openid, user, slots) {
  if (!slots.heightCm && !slots.weightKg && !slots.headCm) {
    return { reply: '请说出身高和体重，例如：宝宝身高65厘米，体重6.5公斤', intent: 'growth' };
  }
  const today = standards.todayStr();
  await db.collection(COL.growth).add({
    data: {
      _openid: openid,
      recordDate: today,
      heightCm: slots.heightCm || null,
      weightKg: slots.weightKg || null,
      headCm: slots.headCm || null,
      createdAt: db.serverDate(),
    },
  });
  const evalResult = standards.evaluateGrowth(user.babyBirthDate, slots.heightCm, slots.weightKg);
  return { reply: `已记录。${evalResult.summary}`, intent: 'growth', data: { evaluation: evalResult } };
}

async function recordFood(openid, user, slots) {
  if (!standards.solidFoodEnabled(user.babyBirthDate)) {
    return { reply: '宝宝未满6个月，暂不建议记录辅食', intent: 'food' };
  }
  const foodName = slots.foodName || '辅食';
  await db.collection(COL.food).add({
    data: {
      _openid: openid,
      foodName,
      amountG: slots.amountG || null,
      reaction: slots.reaction || null,
      recordTime: db.serverDate(),
      createdAt: db.serverDate(),
    },
  });
  return { reply: `已记录辅食：${foodName}`, intent: 'food' };
}

async function dispatchIntent(openid, user, parsed) {
  const { intent, slots } = parsed;
  switch (intent) {
    case 'feeding': return recordFeeding(openid, user, slots);
    case 'feeding_interval': return completeFeedingInterval(openid, user, slots.intervalHours);
    case 'poop': return recordPoop(openid, slots);
    case 'vitamin_record': return recordVitamin(openid, slots);
    case 'vitamin_query': return queryVitamin(openid);
    case 'sleep_start': return sleepStart(openid);
    case 'sleep_end': return sleepEnd(openid);
    case 'growth': return recordGrowth(openid, user, slots);
    case 'food': return recordFood(openid, user, slots);
    case 'daily_report': return { reply: '', intent: 'daily_report', redirectReport: true };
    default:
      return { reply: '抱歉没听懂。试试：「宝宝吃了200毫升奶」「宝宝拉便便了」', intent: 'unknown' };
  }
}

async function getDailyReport(openid, user, dateStr) {
  const day = dateStr || standards.todayStr();
  const { start, end } = standards.dayRange(day);
  const std = standards.getStandard(user.babyBirthDate, start);

  const [feedAll, poopAll, sleepAll, vitRes] = await Promise.all([
    db.collection(COL.feeding).where({ _openid: openid }).limit(100).get(),
    db.collection(COL.poop).where({ _openid: openid }).limit(100).get(),
    db.collection(COL.sleep).where({ _openid: openid, status: 'done' }).limit(100).get(),
    db.collection(COL.vitamin).where({ _openid: openid, recordDate: day }).limit(1).get(),
  ]);

  const feedToday = filterByRange(feedAll.data, 'recordTime', start, end);
  const poopToday = filterByRange(poopAll.data, 'recordTime', start, end);
  const sleepToday = filterByRange(sleepAll.data, 'startTime', start, end);

  const totalMl = feedToday.reduce((s, r) => s + (r.amountMl || 0), 0);
  const milkSt = standards.statusInRange(totalMl, std.milk[0], std.milk[1]);
  const poopSt = standards.statusInRange(poopToday.length, std.poop[0], std.poop[1]);
  const totalSleepH = Math.round((sleepToday.reduce((s, r) => s + (r.durationMinutes || 0), 0) / 60) * 10) / 10;
  const sleepSt = standards.statusInRange(totalSleepH, std.sleep[0], std.sleep[1]);
  const vitToday = vitRes.data[0];

  const sections = [
    { key: 'milk', icon: '🍼', title: '吃奶', displayValue: `${totalMl}ml`, rangeText: `${std.milk[0]}-${std.milk[1]}ml`, percent: Math.min(100, Math.round((totalMl / std.milk[1]) * 100)), status: milkSt.label, ok: milkSt.ok, value: totalMl },
    { key: 'poop', icon: '💩', title: '便便', displayValue: `${poopToday.length}次`, rangeText: `${std.poop[0]}-${std.poop[1]}次`, percent: Math.min(100, Math.round((poopToday.length / std.poop[1]) * 100)), status: poopSt.label, ok: poopSt.ok, value: poopToday.length },
    { key: 'sleep', icon: '😴', title: '睡眠', displayValue: `${totalSleepH}小时`, rangeText: `${std.sleep[0]}-${std.sleep[1]}小时`, percent: Math.min(100, Math.round((totalSleepH / std.sleep[1]) * 100)), status: sleepSt.label, ok: sleepSt.ok, value: totalSleepH },
    { key: 'vitamin', icon: '💊', title: '维生素', displayValue: vitToday ? vitToday.vitaminType : '未记录', rangeText: vitToday ? '已记录' : '未记录', percent: vitToday ? 100 : 0, status: vitToday ? '已记录' : '未记录', ok: !!vitToday, isVitamin: true },
  ];

  const allOk = sections.filter((s) => s.key !== 'food').every((s) => s.ok);
  return {
    date: day,
    monthsOld: Math.round(std.months * 10) / 10,
    sections,
    overall: allOk ? '✅ 宝宝今天各项指标都很正常！' : '⚠️ 请关注未达标项',
    recommendedInterval: `${std.feedInterval[0]}-${std.feedInterval[1]}小时`,
  };
}

async function getDashboard(openid, user) {
  const [report, lastFeed, recent] = await Promise.all([
    getDailyReport(openid, user),
    db.collection(COL.feeding).where({ _openid: openid }).limit(20).get(),
    getRecentRecords(openid, 8),
  ]);
  const milk = report.sections.find((s) => s.key === 'milk');
  const sleep = report.sections.find((s) => s.key === 'sleep');
  const feeds = sortByTimeDesc(lastFeed.data, 'recordTime');
  let nextFeeding = '--:--';
  if (feeds.length && feeds[0].nextFeedingTime) {
    nextFeeding = formatTime(new Date(feeds[0].nextFeedingTime));
  }
  return {
    todayMl: milk ? milk.value : 0,
    todaySleepH: sleep ? sleep.value : 0,
    nextFeeding,
    monthsOld: report.monthsOld,
    recent,
  };
}

async function getRecentRecords(openid, limit) {
  const items = [];
  const [f, p, s] = await Promise.all([
    db.collection(COL.feeding).where({ _openid: openid }).limit(limit).get(),
    db.collection(COL.poop).where({ _openid: openid }).limit(limit).get(),
    db.collection(COL.sleep).where({ _openid: openid }).limit(limit).get(),
  ]);
  f.data = sortByTimeDesc(f.data, 'recordTime');
  p.data = sortByTimeDesc(p.data, 'recordTime');
  s.data = sortByTimeDesc(s.data, 'startTime');
  f.data.forEach((r) => items.push({ type: 'feeding', time: r.recordTime, summary: `吃奶 ${r.amountMl}ml` }));
  p.data.forEach((r) => items.push({ type: 'poop', time: r.recordTime, summary: `便便 ${r.status || '正常'}` }));
  s.data.forEach((r) => items.push({ type: 'sleep', time: r.startTime, summary: r.status === 'ongoing' ? '睡眠（进行中）' : `睡眠 ${r.durationMinutes || 0}分钟` }));
  items.sort((a, b) => new Date(b.time) - new Date(a.time));
  return items.slice(0, limit);
}

async function getGrowthHistory(openid, user) {
  const res = await db.collection(COL.growth).where({ _openid: openid }).limit(200).get();
  const records = res.data.slice().sort((a, b) => String(a.recordDate).localeCompare(String(b.recordDate))).map((r) => ({
    date: r.recordDate,
    heightCm: r.heightCm,
    weightKg: r.weightKg,
    headCm: r.headCm,
  }));
  return {
    records,
    whoCurve: standards.WHO_WEIGHT_BOY_P50.map((p) => ({ month: p.month, weightKg: p.kg })),
    monthsOld: standards.monthsOld(user.babyBirthDate),
  };
}

exports.main = async (event) => {
  try {
    const wxContext = cloud.getWXContext();
    const openid = event.openid || wxContext.OPENID;
    if (!openid) {
      return { success: false, error: '未获取到用户身份，请用真机或开发者工具登录后重试' };
    }

    const action = event.action;

    if (action === 'ping') {
      if (event.quick) {
        return {
          success: true,
          data: {
            message: '云函数连接正常',
            quick: true,
            time: new Date().toISOString(),
          },
        };
      }
      const dbCheck = await dbError.checkCollections(db);
      return {
        success: dbCheck.ok,
        data: {
          message: dbCheck.ok ? '云开发连接正常，数据库集合齐全' : '数据库集合未就绪',
          time: new Date().toISOString(),
          env: cloud.DYNAMIC_CURRENT_ENV,
          dbCheck,
        },
        error: dbCheck.ok ? undefined : dbError.formatDbError({ errCode: -502005 }),
      };
    }

    const user = await ensureUser(openid);
    if (action === 'getDashboard') return { success: true, data: await getDashboard(openid, user) };
    if (action === 'getDailyReport') return { success: true, data: await getDailyReport(openid, user, event.date) };
    if (action === 'getGrowthHistory') return { success: true, data: await getGrowthHistory(openid, user) };
    if (action === 'dbTest') {
      const testAdd = await db.collection(COL.feeding).add({
        data: {
          _openid: openid,
          amountMl: 1,
          recordTime: db.serverDate(),
          createdAt: db.serverDate(),
          isTest: true,
        },
      });
      return { success: true, data: { message: '数据库写入成功', docId: testAdd._id, env: CLOUD_ENV_ID } };
    }

    if (action === 'runFeatureTests') {
      const intentParser = require('./lib/intentParser');
      const dispatchText = async (text) => {
        const state = await getUserState(openid);
        const pending = !!getPendingFeeding(state);
        const parsed = intentParser.parseIntent(text, pending);
        return dispatchIntent(openid, user, parsed);
      };
      const report = await runFeatureTests({
        openid,
        user,
        dispatchText,
        getDashboard,
        getDailyReport,
        getGrowthHistory,
      });
      return { success: report.success, data: report };
    }

    if (action === 'handleIntent') {
      const state = await getUserState(openid);
      const pending = !!getPendingFeeding(state);
      let parsed;
      if (event.intent) {
        parsed = { intent: event.intent, slots: event.slots || {} };
      } else {
        const intentParser = require('./lib/intentParser');
        parsed = intentParser.parseIntent(event.text || '', pending);
      }
      return { success: true, data: await dispatchIntent(openid, user, parsed) };
    }

    return { success: false, error: `未知 action: ${action}` };
  } catch (err) {
    console.error('baby_service error', err);
    const detail = dbError.formatDbError(err);
    const code = dbError.extractErrCode(err);
    return {
      success: false,
      error: detail,
      errCode: code,
      env: CLOUD_ENV_ID,
    };
  }
};
