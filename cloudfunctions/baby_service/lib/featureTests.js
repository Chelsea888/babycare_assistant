/**
 * 按功能设计跑集成测试（需在云函数环境、已登录 openid 下执行）
 */
const intentParser = require('./intentParser');

function assert(cond, msg) {
  if (!cond) throw new Error(msg || '断言失败');
}

async function runStep(name, fn, results) {
  const item = { name, ok: false };
  const t0 = Date.now();
  try {
    const detail = await fn();
    item.ok = true;
    item.detail = typeof detail === 'string' ? detail : (detail && detail.reply) || JSON.stringify(detail).slice(0, 120);
    item.ms = Date.now() - t0;
  } catch (err) {
    item.error = err.message || String(err);
    item.ms = Date.now() - t0;
  }
  results.push(item);
  return item.ok;
}

async function runFeatureTests(ctx) {
  const { openid, user, dispatchText, getDashboard, getDailyReport, getGrowthHistory } = ctx;
  const results = [];

  await runStep('0. 用户档案', async () => {
    assert(user && user.babyBirthDate, '缺少用户档案');
    return `生日 ${user.babyBirthDate}`;
  }, results);

  await runStep('1. 意图解析-吃奶', async () => {
    const p = intentParser.parseIntent('宝宝吃了150毫升奶', false);
    assert(p.intent === 'feeding' && p.slots.amountMl === 150, '解析吃奶失败');
    return `intent=${p.intent} ml=${p.slots.amountMl}`;
  }, results);

  await runStep('2. 吃奶+间隔', async () => {
    const r1 = await dispatchText('宝宝吃了150毫升奶');
    assert(r1.needFollowup && r1.intent === 'feeding', '吃奶应等待间隔');
    const r2 = await dispatchText('3.5小时');
    assert(r2.intent === 'feeding_interval' && /下一次/.test(r2.reply || ''), '间隔应设置下次吃奶');
    return r2.reply;
  }, results);

  await runStep('3. 便便', async () => {
    const r = await dispatchText('宝宝拉便便了');
    assert(r.intent === 'poop' && /便便/.test(r.reply || ''), '便便记录失败');
    return r.reply;
  }, results);

  await runStep('4. 维生素D3', async () => {
    const r = await dispatchText('今天吃了D3');
    assert(r.intent === 'vitamin_record', '维生素记录意图错误');
    assert(/D3|已经记录/.test(r.reply || ''), '维生素记录失败');
    return r.reply;
  }, results);

  await runStep('5. 维生素查询', async () => {
    const r = await dispatchText('今天吃什么维生素');
    assert(r.intent === 'vitamin_query' && r.reply, '维生素查询失败');
    return r.reply;
  }, results);

  await runStep('6. 睡眠开始', async () => {
    const r = await dispatchText('宝宝开始睡觉了');
    assert(r.intent === 'sleep_start' && /睡眠/.test(r.reply || ''), '睡眠开始失败');
    return r.reply;
  }, results);

  await runStep('7. 睡眠结束', async () => {
    const r = await dispatchText('宝宝醒了');
    assert(r.intent === 'sleep_end' && /睡/.test(r.reply || ''), '睡眠结束失败');
    return r.reply;
  }, results);

  await runStep('8. 生长记录', async () => {
    const r = await dispatchText('宝宝身高65厘米，体重6.5公斤');
    assert(r.intent === 'growth' && /记录/.test(r.reply || ''), '生长记录失败');
    return r.reply;
  }, results);

  await runStep('9. 辅食(未满6月应提示)', async () => {
    const r = await dispatchText('宝宝吃了米粉');
    assert(r.intent === 'food' && /6个月|辅食/.test(r.reply || ''), '辅食逻辑异常');
    return r.reply;
  }, results);

  await runStep('10. 今日报告入口', async () => {
    const r = await dispatchText('今日报告');
    assert(r.intent === 'daily_report' && r.redirectReport, '日报入口失败');
    return 'redirectReport=true';
  }, results);

  await runStep('11. 首页看板', async () => {
    const d = await getDashboard(openid, user);
    assert(typeof d.todayMl === 'number', '看板缺少 todayMl');
    assert(Array.isArray(d.recent), '看板缺少 recent');
    return `奶量${d.todayMl}ml 睡眠${d.todaySleepH}h`;
  }, results);

  await runStep('12. 日报', async () => {
    const rep = await getDailyReport(openid, user);
    assert(rep.sections && rep.sections.length >= 4, '日报板块不足');
    return `${rep.sections.length}项 ${rep.overall}`;
  }, results);

  await runStep('13. 生长历史', async () => {
    const g = await getGrowthHistory(openid, user);
    assert(Array.isArray(g.records), '生长历史格式错误');
    assert(g.records.length >= 1, '应含刚写入的生长记录');
    return `${g.records.length}条 WHO曲线${(g.whoCurve || []).length}点`;
  }, results);

  const passed = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok);

  return {
    success: failed.length === 0,
    summary: `通过 ${passed}/${results.length}`,
    openid: openid ? openid.slice(0, 8) + '...' : '',
    results,
    failed: failed.map((f) => ({ name: f.name, error: f.error })),
  };
}

module.exports = { runFeatureTests };
