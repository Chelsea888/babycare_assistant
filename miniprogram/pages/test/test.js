Page({
  data: {
    running: false,
    summary: '',
    allOk: false,
    results: [],
    finishedAt: '',
  },

  onRunLocal() {
    wx.showLoading({ title: '连接中' });
    wx.cloud.callFunction({
      name: 'baby_service',
      data: { action: 'ping', quick: true },
      timeout: 15000,
    }).then((res) => {
      wx.hideLoading();
      const r = res.result;
      const ok = !!(r && r.success);
      this.setData({
        summary: ok ? '云端连接正常' : '连接失败',
        allOk: ok,
        results: [{
          name: 'ping',
          ok,
          detail: (r && r.data && r.data.message) || (r && r.error) || '',
          ms: 0,
        }],
        finishedAt: formatTime(new Date()),
      });
    }).catch((err) => {
      wx.hideLoading();
      wx.showToast({ title: err.errMsg || '失败', icon: 'none' });
    });
  },

  onRunAll() {
    if (this.data.running) return;
    this.setData({ running: true, results: [], summary: '' });

    wx.showLoading({ title: '运行测试', mask: true });
    wx.cloud.callFunction({
      name: 'baby_service',
      data: { action: 'runFeatureTests' },
      timeout: 120000,
    }).then((res) => {
      wx.hideLoading();
      const r = res.result || {};
      const data = r.data || {};
      this.setData({
        running: false,
        summary: data.summary || (r.success ? '完成' : '有失败项'),
        allOk: !!(r.success && data.success),
        results: data.results || [],
        finishedAt: formatTime(new Date()),
      });
      if (!r.success) {
        wx.showModal({
          title: '测试未全部通过',
          content: (data.failed || []).map((f) => f.name + ': ' + f.error).join('\n') || r.error || '未知错误',
          showCancel: false,
        });
      } else {
        wx.showToast({ title: '全部通过', icon: 'success' });
      }
    }).catch((err) => {
      wx.hideLoading();
      this.setData({ running: false });
      wx.showModal({
        title: '测试中断',
        content: err.errMsg || err.message || '请确认已部署 baby_service',
        showCancel: false,
      });
    });
  },
});

function formatTime(d) {
  const pad = (n) => String(n).padStart(2, '0');
  return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
}
