#!/usr/bin/env node
/**
 * 本地单元测试（无需云环境）
 * 运行：node tests/run-local.js
 */
const path = require('path');

const intentParser = require(path.join(__dirname, '../cloudfunctions/baby_service/lib/intentParser'));
const standards = require(path.join(__dirname, '../cloudfunctions/baby_service/lib/standards'));

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log('  ✓', name);
    passed++;
  } catch (e) {
    console.log('  ✗', name);
    console.log('   ', e.message);
    failed++;
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg || 'assert failed');
}

console.log('\n=== 意图解析 ===\n');

test('吃奶 150ml', () => {
  const r = intentParser.parseIntent('宝宝吃了150毫升奶', false);
  assert(r.intent === 'feeding' && r.slots.amountMl === 150);
});

test('吃奶间隔 3.5小时（待回复）', () => {
  const r = intentParser.parseIntent('3.5小时', true);
  assert(r.intent === 'feeding_interval' && r.slots.intervalHours === 3.5);
});

test('便便', () => {
  const r = intentParser.parseIntent('宝宝拉便便了', false);
  assert(r.intent === 'poop');
});

test('维生素 D3', () => {
  const r = intentParser.parseIntent('今天吃了D3', false);
  assert(r.intent === 'vitamin_record' && r.slots.vitaminType === 'D3');
});

test('睡眠开始/结束', () => {
  assert(intentParser.parseIntent('宝宝开始睡觉了', false).intent === 'sleep_start');
  assert(intentParser.parseIntent('宝宝醒了', false).intent === 'sleep_end');
});

test('生长', () => {
  const r = intentParser.parseIntent('宝宝身高65厘米，体重6.5公斤', false);
  assert(r.intent === 'growth' && r.slots.heightCm === 65 && r.slots.weightKg === 6.5);
});

test('日报', () => {
  assert(intentParser.parseIntent('今日报告', false).intent === 'daily_report');
});

console.log('\n=== 月龄标准 ===\n');

test('默认生日月龄', () => {
  const m = standards.monthsOld(standards.BABY_BIRTH_DEFAULT);
  assert(m >= 0 && m < 24, '月龄应在合理范围');
});

test('吃奶标准区间', () => {
  const s = standards.getStandard(standards.BABY_BIRTH_DEFAULT);
  assert(s.milk && s.milk.length === 2 && s.milk[1] > s.milk[0]);
});

test('生长评估', () => {
  const e = standards.evaluateGrowth(standards.BABY_BIRTH_DEFAULT, 65, 6.5);
  assert(e.summary && typeof e.ok === 'boolean');
});

test('未满6月不可辅食', () => {
  assert(standards.solidFoodEnabled(standards.BABY_BIRTH_DEFAULT) === false);
});

console.log('\n---');
console.log(`本地测试：通过 ${passed}，失败 ${failed}`);
console.log('\n云端集成测试：小程序打开「功能测试」页，或云函数 baby_service 传入 {"action":"runFeatureTests"}\n');

process.exit(failed > 0 ? 1 : 0);
