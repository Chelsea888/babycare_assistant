const envConfig = require('../config/env');

let inited = false;

function initCloud() {
  if (inited) return true;
  if (!wx.cloud) {
    console.error('[云开发] 基础库过低');
    return false;
  }
  const envId = wx.getStorageSync('cloudEnvId') || envConfig.cloudEnvId;
  if (!envId) {
    console.error('[云开发] 请在 config/env.js 填写 cloudEnvId');
    return false;
  }
  wx.cloud.init({
    traceUser: true,
    env: envId,
  });
  inited = true;
  console.log('[云开发] 环境:', envId);
  return true;
}

function checkCloudReady() {
  return new Promise((resolve, reject) => {
    if (!initCloud()) {
      reject(new Error('当前环境不支持云开发或未配置 cloudEnvId'));
      return;
    }
    wx.cloud.callFunction({
      name: 'baby_service',
      data: { action: 'ping', quick: true },
      timeout: 15000,
      success(res) {
        const r = res.result;
        if (r && r.success) {
          resolve(r.data);
          return;
        }
        reject(new Error((r && r.error) || '云函数未部署'));
      },
      fail(err) {
        const msg = err.errMsg || err.message || String(err);
        if (/timeout|超时/i.test(msg)) {
          reject(new Error('连接云函数超时，请检查网络后重试，或确认已部署 baby_service'));
        } else {
          reject(new Error(msg));
        }
      },
    });
  });
}

module.exports = { initCloud, checkCloudReady, envConfig };
