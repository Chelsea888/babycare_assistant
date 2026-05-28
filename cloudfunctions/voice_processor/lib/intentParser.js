/** 规则意图解析 */
function extractMl(text) {
  const patterns = [/(\d+)\s*(?:毫升|ml|mL|ML|cc)/i, /(?:吃了|喝了|喂奶|喝奶).*?(\d+)/, /(\d+)\s*奶/];
  for (let i = 0; i < patterns.length; i++) {
    const m = text.match(patterns[i]);
    if (m) return parseInt(m[1], 10);
  }
  return null;
}

function extractHours(text) {
  const m = text.match(/(\d+(?:\.\d+)?)\s*(?:小时|个小时|钟头|h)/i) || text.match(/间隔\s*(\d+(?:\.\d+)?)/);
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

function parseIntent(text, pendingFeeding) {
  text = (text || '').trim();
  if (!text) return { intent: 'unknown', slots: {} };
  if (pendingFeeding) {
    const h = extractHours(text);
    if (h != null) return { intent: 'feeding_interval', slots: { intervalHours: h } };
  }
  if (/今日报告|日报/.test(text)) return { intent: 'daily_report', slots: {} };
  const vit = extractVitamin(text);
  if (vit && /吃了|服用|滴了/.test(text)) return { intent: 'vitamin_record', slots: { vitaminType: vit } };
  if (/开始睡|睡着了|睡觉了/.test(text) && !/醒了/.test(text)) return { intent: 'sleep_start', slots: {} };
  if (/醒了|睡醒/.test(text)) return { intent: 'sleep_end', slots: {} };
  if (/拉便便|便便了/.test(text)) return { intent: 'poop', slots: { status: extractPoopStatus(text) } };
  const ml = extractMl(text);
  if (ml != null || /吃奶|喝奶|喂奶/.test(text)) return { intent: 'feeding', slots: { amountMl: ml || 0 } };
  return { intent: 'unknown', slots: {} };
}

module.exports = { parseIntent };
