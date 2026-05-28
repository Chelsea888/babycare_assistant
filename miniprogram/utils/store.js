const cloudApi = require('./cloudApi');

const listeners = {};

const store = {
  _app: null,

  init(app) {
    store._app = app;
  },

  subscribe(event, fn) {
    if (!listeners[event]) listeners[event] = [];
    listeners[event].push(fn);
    return function unsubscribe() {
      listeners[event] = listeners[event].filter((f) => f !== fn);
    };
  },

  notify(event, payload) {
    (listeners[event] || []).forEach((fn) => {
      try { fn(payload); } catch (e) { console.error(e); }
    });
  },

  refreshDashboard() {
    return cloudApi.getDashboard().then((data) => {
      if (store._app && data) {
        const g = store._app.globalData;
        g.todayMl = data.todayMl;
        g.todaySleepH = data.todaySleepH;
        g.nextFeeding = data.nextFeeding;
        g.monthsOld = data.monthsOld;
        g.recentRecords = data.recent || [];
      }
      return data;
    });
  },

  applyVoiceResult(res) {
    if (store._app) {
      store._app.globalData.needFollowup = !!res.needFollowup;
      store._app.globalData.followupType = res.followupType || '';
    }
    store.notify('voice', res);
    if (res.intent !== 'daily_report') {
      return store.refreshDashboard();
    }
    return Promise.resolve();
  },
};

module.exports = store;
