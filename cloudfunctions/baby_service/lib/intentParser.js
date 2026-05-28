/** 规则意图解析（LLM 失败时兜底） */
function extractMl(text) {
  const patterns = [
    /(\d+)\s*(?:毫升|ml|mL|ML|cc)/i,
    /(?:吃了|喝了|喂奶|喝奶).*?(\d+)/,
    /(\d+)\s*奶/,
  ];
  for (let i = 0; i < patterns.length; i++) {
    const m = text.match(patterns[i]);
    if (m) return parseInt(m[1], 10);
  }
  return null;
}

function extractHours(text) {
  const m = text.match(/(\d+(?:\.\d+)?)\s*(?:小时|个小时|钟头|h)/i)
    || text.match(/间隔\s*(\d+(?:\.\d+)?)/);
  return m ? parseFloat(m[1]) : null;
}

function extractVitamin(text) {
  if (/维生素AD|维AD|[^A-Z]AD[^A-Z0-9]|^AD/.test(text)) return 'AD';
  if (/维生素D3|维D3|滴D3|D3/i.test(text)) return 'D3';
  return null;
}

function extractPoopStatus(text) {
  if (/稀|拉肚子|水样/.test(text)) return '稀';
  if (/干|硬|便秘/.test(text)) return '干硬';
  return '正常';
}

function extractGrowth(text) {
  const slots = {};
  const hm = text.match(/身高\s*(\d+(?:\.\d+)?)\s*(?:厘米|cm)/i);
  const wm = text.match(/体重\s*(\d+(?:\.\d+)?)\s*(?:公斤|千克|kg)/i);
  const om = text.match(/头围\s*(\d+(?:\.\d+)?)\s*(?:厘米|cm)/i);
  if (hm) slots.heightCm = parseFloat(hm[1]);
  if (wm) slots.weightKg = parseFloat(wm[1]);
  if (om) slots.headCm = parseFloat(om[1]);
  return slots;
}

function extractFood(text) {
  const slots = {};
  const am = text.match(/(\d+(?:\.\d+)?)\s*(?:克|g|G)/i);
  if (am) slots.amountG = parseFloat(am[1]);
  const foods = ['米粉', '米糊', '蔬菜泥', '水果泥', '肉泥', '蛋黄', '粥'];
  for (let i = 0; i < foods.length; i++) {
    if (text.indexOf(foods[i]) >= 0) { slots.foodName = foods[i]; break; }
  }
  if (!slots.foodName) {
    const m = text.match(/吃了(.{2,10}?)(?:，|$|。|\.)/);
    if (m) slots.foodName = m[1].trim();
  }
  if (/过敏|红疹|呕吐/.test(text)) slots.reaction = '过敏';
  else if (/喜欢|爱吃/.test(text)) slots.reaction = '喜欢';
  return slots;
}

function parseIntent(text, pendingFeeding) {
  text = (text || '').trim();
  if (!text) return { intent: 'unknown', slots: {} };

  if (pendingFeeding) {
    const h = extractHours(text);
    if (h != null) return { intent: 'feeding_interval', slots: { intervalHours: h } };
  }

  if (/今日报告|日报|今天怎么样/.test(text)) return { intent: 'daily_report', slots: {} };
  if (/今天吃什么维生素|该吃什么维生素/.test(text)) return { intent: 'vitamin_query', slots: {} };

  const vit = extractVitamin(text);
  if (vit && /吃了|服用|补充|滴了|已经/.test(text)) {
    return { intent: 'vitamin_record', slots: { vitaminType: vit } };
  }

  if (/开始睡|睡着了|入睡|睡觉了/.test(text) && !/醒了|睡醒/.test(text)) {
    return { intent: 'sleep_start', slots: {} };
  }
  if (/醒了|睡醒|起床了/.test(text)) return { intent: 'sleep_end', slots: {} };

  if (/拉便便|大便|拉屎|排便|便便了/.test(text)) {
    return { intent: 'poop', slots: { status: extractPoopStatus(text) } };
  }

  const ml = extractMl(text);
  if (ml != null || /吃奶|喝奶|喂奶|母乳|配方奶|奶量/.test(text)) {
    return { intent: 'feeding', slots: { amountMl: ml || 0 } };
  }

  const growth = extractGrowth(text);
  if (growth.heightCm || growth.weightKg || growth.headCm) {
    return { intent: 'growth', slots: growth };
  }

  const food = extractFood(text);
  if (/辅食|米粉|米糊/.test(text) || (food.foodName && food.amountG)) {
    return { intent: 'food', slots: food };
  }

  return { intent: 'unknown', slots: { raw: text } };
}

module.exports = { parseIntent, extractMl, extractHours };
