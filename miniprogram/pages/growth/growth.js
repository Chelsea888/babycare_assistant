const cloudApi = require('../../utils/cloudApi');

Page({
  data: {
    monthsOld: '-',
    records: [],
    heightCm: '',
    weightKg: '',
    headCm: '',
    whoCurve: [],
  },

  onShow() { this.load(); },

  load() {
    cloudApi.getGrowthHistory().then((data) => {
      const records = (data.records || []).map((r) => ({
        ...r,
        evalOk: true,
        evalText: '已记录',
      }));
      this.setData({
        monthsOld: data.monthsOld,
        records,
        whoCurve: data.whoCurve || [],
      });
      this.drawChart(data.records || [], data.whoCurve || []);
    }).catch((err) => wx.showToast({ title: err.message || '加载失败', icon: 'none' }));
  },

  onField(e) {
    const f = e.currentTarget.dataset.f;
    this.setData({ [f]: e.detail.value });
  },

  onSaveGrowth() {
    const parts = [];
    if (this.data.heightCm) parts.push('宝宝身高' + this.data.heightCm + '厘米');
    if (this.data.weightKg) parts.push('体重' + this.data.weightKg + '公斤');
    if (this.data.headCm) parts.push('头围' + this.data.headCm + '厘米');
    if (!parts.length) {
      wx.showToast({ title: '请填写身高或体重', icon: 'none' });
      return;
    }
    wx.showLoading({ title: '保存中' });
    cloudApi.sendText(parts.join('，')).then((res) => {
      wx.hideLoading();
      if (res.success) {
        wx.showToast({ title: '已保存' });
        this.setData({ heightCm: '', weightKg: '', headCm: '' });
        this.load();
      } else {
        wx.showToast({ title: res.error || '失败', icon: 'none' });
      }
    }).catch((err) => {
      wx.hideLoading();
      wx.showToast({ title: err.message, icon: 'none' });
    });
  },

  drawChart(records, whoCurve) {
    const query = wx.createSelectorQuery().in(this);
    query.select('#weightChart').fields({ node: true, size: true }).exec((res) => {
      if (!res[0] || !res[0].node) return;
      const canvas = res[0].node;
      const ctx = canvas.getContext('2d');
      const dpr = wx.getSystemInfoSync().pixelRatio;
      const w = res[0].width;
      const h = res[0].height;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);
      const pts = records.filter((r) => r.weightKg).map((r, i) => ({ x: i, y: r.weightKg }));
      if (!pts.length) return;
      const maxY = Math.max(...pts.map((p) => p.y), 10);
      const pad = 30;
      ctx.strokeStyle = '#91d5ff';
      ctx.beginPath();
      whoCurve.forEach((p, i) => {
        const x = pad + (i / 12) * (w - pad * 2);
        const y = h - pad - (p.weightKg / maxY) * (h - pad * 2);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.strokeStyle = '#ff6b9d';
      ctx.beginPath();
      pts.forEach((p, i) => {
        const x = pad + (i / Math.max(pts.length - 1, 1)) * (w - pad * 2);
        const y = h - pad - (p.y / maxY) * (h - pad * 2);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
    });
  },
});
