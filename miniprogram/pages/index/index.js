const cloudApi = require('../../utils/cloudApi');
const store = require('../../utils/store');
const babyStandard = require('../../utils/babyStandard');
const voiceInput = require('../../utils/voiceInput');

Page({
  data: {
    babyName: '宝宝',
    babyBirthDate: babyStandard.BABY_BIRTH_DEFAULT,
    monthsOld: '-',
    todayMl: 0,
    todaySleepH: 0,
    nextFeeding: '--:--',
    messages: [],
    msgId: 0,
    scrollInto: '',
    inputText: '',
    recording: false,
    needFollowup: false,
    recentList: [],
    asrEnabled: false,
    showConfirm: false,
    confirmText: '',
    voiceBusy: false,
  },

  _unsub: null,
  _recCtrl: null,
  _recordAuthorized: false,
  _voiceBusy: false,
  _asrChecked: false,
  _lastRefresh: 0,

  onLoad() {
    this._recCtrl = voiceInput.createRecorderController({
      onStop: (res) => this.onRecordStop(res),
      onTooShort: () => {
        this.setData({ recording: false });
        wx.showToast({ title: '请按住稍长一点', icon: 'none' });
      },
      onError: () => {
        this.setData({ recording: false });
        wx.showToast({ title: '录音失败，请稍后再试', icon: 'none' });
      },
    });

    this.addMsg('assistant', '你好！按住左下角麦克风说话，松开后核对文字再发送。也可点上方快捷按钮。');
    this._unsub = store.subscribe('dashboard', () => {
      this.syncFromGlobal();
      this.refresh(false);
    });
    this._unsubVoice = store.subscribe('voice', () => this.syncFromGlobal());
    this.syncFromGlobal();
  },

  onUnload() {
    if (this._unsub) this._unsub();
    if (this._unsubVoice) this._unsubVoice();
  },

  onShow() {
    this.syncFromGlobal();
    this.refresh(false);
    if (!this._asrChecked) {
      this._asrChecked = true;
      setTimeout(() => this.checkAsr(), 2000);
    }
  },

  checkAsr() {
    cloudApi.getAsrStatus().then((s) => {
      this.setData({ asrEnabled: !!(s && s.configured) });
    }).catch(() => {
      this.setData({ asrEnabled: false });
    });
  },

  syncFromGlobal() {
    const g = getApp().globalData;
    this.setData({
      todayMl: g.todayMl,
      todaySleepH: g.todaySleepH,
      nextFeeding: g.nextFeeding,
      monthsOld: g.monthsOld,
      needFollowup: g.needFollowup,
      babyBirthDate: g.babyBirthDate || babyStandard.BABY_BIRTH_DEFAULT,
      babyName: g.babyName || '宝宝',
    });
  },

  refresh(force) {
    const now = Date.now();
    if (!force && now - this._lastRefresh < 30000) return;
    this._lastRefresh = now;
    store.refreshDashboard().then((data) => {
      if (!data) return;
      this.setData({
        recentList: (data.recent || []).map(formatRecent),
        todayMl: data.todayMl,
        todaySleepH: data.todaySleepH,
        nextFeeding: data.nextFeeding,
        monthsOld: data.monthsOld,
      });
    }).catch((err) => console.warn('dashboard', err));
  },

  addMsg(role, text) {
    const id = this.data.msgId + 1;
    this.setData({
      messages: this.data.messages.concat([{ id, role, text }]),
      msgId: id,
      scrollInto: 'msg-' + id,
    });
  },

  onInput(e) { this.setData({ inputText: e.detail.value }); },
  onConfirmInput(e) { this.setData({ confirmText: e.detail.value }); },
  preventMove() { return false; },
  onConfirmCancel() { this.setData({ showConfirm: false, confirmText: '' }); },

  onConfirmSend() {
    const text = (this.data.confirmText || '').trim();
    if (!text) {
      wx.showToast({ title: '内容不能为空', icon: 'none' });
      return;
    }
    this.setData({ showConfirm: false, confirmText: '' });
    this.send(text);
  },

  onChip(e) { this.send(e.currentTarget.dataset.t); },

  goTest() {
    wx.navigateTo({ url: '/pages/test/test' });
  },

  onSend() {
    const t = this.data.inputText.trim();
    if (!t) return;
    this.setData({ inputText: '' });
    this.send(t);
  },

  send(text) {
    this.addMsg('user', text);
    wx.showLoading({ title: '处理中', mask: true });
    cloudApi.sendText(text).then((res) => {
      wx.hideLoading();
      if (!res.success) {
        this.addMsg('assistant', res.error || res.reply || '处理失败');
        return;
      }
      this.addMsg('assistant', res.reply);
      store.applyVoiceResult(res).then(() => {
        this.syncFromGlobal();
        this.refresh(true);
      });
      if (res.intent === 'daily_report' || res.redirectReport) {
        wx.switchTab({ url: '/pages/report/report' });
      }
      if (res.needFollowup) wx.vibrateShort({ type: 'light' });
    }).catch((err) => {
      wx.hideLoading();
      this.addMsg('assistant', err.message || '请求失败');
    });
  },

  onMicStart() {
    if (this._voiceBusy) {
      wx.showToast({ title: '请等待上次识别完成', icon: 'none' });
      return;
    }
    if (this._recCtrl.isActive()) return;

    const begin = () => {
      if (this._recCtrl.pressStart()) {
        this.setData({ recording: true, showConfirm: false });
        wx.vibrateShort({ type: 'light' });
      }
    };

    if (this._recordAuthorized) { begin(); return; }
    wx.authorize({
      scope: 'scope.record',
      success: () => { this._recordAuthorized = true; begin(); },
      fail: () => wx.showModal({ title: '需要麦克风权限', content: '请在设置中允许录音', showCancel: false }),
    });
  },

  onMicEnd() {
    if (!this.data.recording && !this._recCtrl.isActive()) return;
    this.setData({ recording: false });
    this._recCtrl.pressEnd();
  },

  onMicCancel() {
    this.setData({ recording: false });
    this._recCtrl.cancel();
  },

  onRecordStop(res) {
    this.setData({ recording: false });
    if (!res || !res.tempFilePath || this._voiceBusy) return;

    this._voiceBusy = true;
    this.setData({ voiceBusy: true });

    if (!this.data.asrEnabled) {
      this._voiceBusy = false;
      this.setData({ voiceBusy: false });
      wx.showModal({ title: 'ASR 未配置', content: '请部署 asr_transcribe 并配置腾讯云密钥', showCancel: false });
      return;
    }

    wx.showLoading({ title: '语音识别中', mask: true });
    const cloudPath = 'voice/' + Date.now() + '.mp3';
    wx.cloud.uploadFile({ cloudPath, filePath: res.tempFilePath })
      .then((up) => cloudApi.transcribeVoice(up.fileID))
      .then((vr) => {
        wx.hideLoading();
        this._voiceBusy = false;
        this.setData({ voiceBusy: false });
        if (vr && vr.success && vr.recognizedText) {
          this.setData({ showConfirm: true, confirmText: vr.recognizedText });
          return;
        }
        wx.showModal({
          title: '识别失败',
          content: ((vr && vr.asrMessage) || (vr && vr.error) || '识别失败') + '\n\n请用文字或快捷按钮',
          showCancel: false,
        });
      })
      .catch((err) => {
        wx.hideLoading();
        this._voiceBusy = false;
        this.setData({ voiceBusy: false });
        wx.showToast({ title: err.message || '识别失败', icon: 'none' });
      });
  },
});

function formatRecent(item) {
  const d = new Date(item.time);
  const pad = (n) => String(n).padStart(2, '0');
  return Object.assign({}, item, {
    timeDisplay: (d.getMonth() + 1) + '/' + d.getDate() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()),
  });
}
