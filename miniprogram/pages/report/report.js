const cloudApi = require('../../utils/cloudApi');

Page({
  data: {
    loading: true,
    reportDate: '',
    monthsOld: '-',
    sections: [],
    overall: '',
    recommendedInterval: '',
  },

  onShow() { this.loadReport(); },

  loadReport() {
    this.setData({ loading: true });
    const today = formatDate(new Date());
    cloudApi.getDailyReport(today).then((data) => {
      this.setData({
        loading: false,
        reportDate: data.date || today,
        monthsOld: data.monthsOld,
        sections: data.sections || [],
        overall: data.overall || '',
        recommendedInterval: data.recommendedInterval || '',
      });
    }).catch((err) => {
      this.setData({ loading: false });
      wx.showToast({ title: err.message || '加载失败', icon: 'none' });
    });
  },

  onRefresh() { this.loadReport(); },
});

function formatDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + day;
}
