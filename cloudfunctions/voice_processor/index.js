const cloud = require('wx-server-sdk');
const intentParser = require('./lib/intentParser');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

async function getPendingState(openid) {
  const res = await db.collection('user_state').where({ _openid: openid }).limit(1).get();
  return !!(res.data[0] && res.data[0].pendingFeeding);
}

exports.main = async (event) => {
  try {
    const wxContext = cloud.getWXContext();
    const openid = event.openid || wxContext.OPENID;
    if (!openid) {
      return { success: false, error: '需要用户登录' };
    }

    const text = (event.text || '').trim();
    if (!text) {
      return { success: false, reply: '请输入文字内容', intent: 'unknown' };
    }

    const pendingFeeding = await getPendingState(openid);
    const parsed = intentParser.parseIntent(text, pendingFeeding);

    const babyRes = await cloud.callFunction({
      name: 'baby_service',
      data: {
        action: 'handleIntent',
        openid,
        text,
        intent: parsed.intent,
        slots: parsed.slots || {},
      },
    });

    const result = babyRes.result || {};
    if (!result.success) {
      return { success: false, reply: result.error || '处理失败', intent: parsed.intent };
    }

    const data = result.data || {};
    return {
      success: true,
      reply: data.reply,
      intent: data.intent || parsed.intent,
      needFollowup: data.needFollowup,
      followupType: data.followupType,
      data: data.data,
      redirectReport: data.redirectReport,
      recognizedText: text,
    };
  } catch (err) {
    console.error('voice_processor', err);
    return { success: false, error: err.message || String(err) };
  }
};
