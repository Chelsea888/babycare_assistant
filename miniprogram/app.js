const store = require('./utils/store');
const { initCloud, checkCloudReady, envConfig } = require('./utils/cloud');

App({
  onLaunch() {
    if (!initCloud()) {
      wx.showModal({
        title: '需要云开发',
        content: '请在微信开发者工具中开通云开发，并使用 2.2.3+ 基础库。',
        showCancel: false,
      });
      return;
    }

    if (envConfig.subscribeTemplateId) {
      wx.setStorageSync('subscribeTemplateId', envConfig.subscribeTemplateId);
    }

    store.init(this);

    checkCloudReady()
      .then(() => this.loadDashboard())
      .catch((err) => {
        console.warn('[云开发] 自检未通过:', err.message);
        this.loadDashboard().catch(() => {});
      });
  },

  globalData: {
    babyName: '宝宝',
    babyBirthDate: '2026-01-23',
    monthsOld: 0,
    todayMl: 0,
    todaySleepH: 0,
    nextFeeding: '--:--',
    needFollowup: false,
    followupType: '',
    recentRecords: [],
  },

  loadDashboard() {
    return store.refreshDashboard().then((data) => {
      if (data) {
        this.globalData.todayMl = data.todayMl;
        this.globalData.todaySleepH = data.todaySleepH;
        this.globalData.nextFeeding = data.nextFeeding;
        this.globalData.monthsOld = data.monthsOld;
        this.globalData.recentRecords = data.recent || [];
      }
      store.notify('dashboard');
      return data;
    });
  },
});
