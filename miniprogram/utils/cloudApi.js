const CF_TIMEOUT = 60000;
const CF_TIMEOUT_SHORT = 20000;

function formatCloudError(err) {
  const msg = err.message || err.errMsg || String(err);
  if (/timeout|超时|504003/i.test(msg)) {
    return '请求超时：请检查网络，并在云开发控制台将 baby_service / asr_transcribe 超时设为 60 秒后重新部署';
  }
  if (msg.indexOf('502001') >= 0 || msg.indexOf('502005') >= 0) {
    if (msg.indexOf('请检查') >= 0 || msg.indexOf('集合') >= 0) return msg;
    return '数据库错误：请确认云环境 cloud1-d7gmlhipx4c26e559 已部署 baby_service';
  }
  if (msg.indexOf('FUNCTION_NOT_FOUND') >= 0 || msg.indexOf('-501000') >= 0) {
    return '云函数未部署：请上传并部署 baby_service';
  }
  return msg;
}

function callFunction(name, data, timeout) {
  const ms = timeout || CF_TIMEOUT;
  const run = () => new Promise((resolve, reject) => {
    wx.cloud.callFunction({
      name,
      data: data || {},
      timeout: ms,
      success(res) {
        resolve(res.result);
      },
      fail(err) {
        reject(new Error(formatCloudError({ message: err.errMsg || err.message || String(err) })));
      },
    });
  });

  return run().catch((err) => {
    if (!/timeout|超时|504003/i.test(err.message)) throw err;
    return run();
  });
}

function callBaby(action, data, timeout) {
  return callFunction('baby_service', Object.assign({ action }, data || {}), timeout).then((r) => {
    if (!r || !r.success) {
      return Promise.reject(new Error((r && r.error) || '请求失败'));
    }
    return r.data;
  });
}

function getDashboard() {
  return callBaby('getDashboard', null, CF_TIMEOUT);
}

function getDailyReport(date) {
  return callBaby('getDailyReport', { date }, CF_TIMEOUT);
}

function getGrowthHistory() {
  return callBaby('getGrowthHistory', null, CF_TIMEOUT);
}

function sendText(text) {
  return callFunction('baby_service', { action: 'handleIntent', text: text || '' }, CF_TIMEOUT_SHORT).then((r) => {
    if (!r || !r.success) {
      const errMsg = (r && r.error) || '处理失败';
      const extra = (r && r.errCode) ? ` (${r.errCode})` : '';
      return {
        success: false,
        error: errMsg + extra,
        reply: errMsg,
      };
    }
    const data = r.data || {};
    const reply = data.reply || (data.redirectReport ? '正在为您打开今日报告' : '');
    return {
      success: true,
      reply,
      intent: data.intent,
      needFollowup: data.needFollowup,
      followupType: data.followupType,
      data: data.data,
      redirectReport: data.redirectReport,
    };
  });
}

function transcribeVoice(fileID) {
  return callFunction('asr_transcribe', { fileID }, CF_TIMEOUT);
}

function getAsrStatus() {
  return callFunction('asr_transcribe', { action: 'asrStatus' }, CF_TIMEOUT_SHORT);
}

function requestSubscribe() {
  const tmplId = wx.getStorageSync('subscribeTemplateId');
  if (!tmplId) return Promise.resolve(false);
  return new Promise((resolve) => {
    wx.requestSubscribeMessage({
      tmplIds: [tmplId],
      success: () => resolve(true),
      fail: () => resolve(false),
    });
  });
}

function runFeatureTests() {
  return callFunction('baby_service', { action: 'runFeatureTests' }, CF_TIMEOUT);
}

module.exports = {
  callBaby,
  getDashboard,
  getDailyReport,
  getGrowthHistory,
  sendText,
  transcribeVoice,
  getAsrStatus,
  requestSubscribe,
  runFeatureTests,
};
