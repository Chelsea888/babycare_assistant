const ICON_MAP = {
  feeding: { icon: '🍼', title: '吃奶', bg: '#fff0f5' },
  poop: { icon: '💩', title: '便便', bg: '#f6ffed' },
  sleep: { icon: '😴', title: '睡眠', bg: '#e6f7ff' },
  vitamin: { icon: '💊', title: '维生素', bg: '#fff7e6' },
  growth: { icon: '📏', title: '生长', bg: '#f9f0ff' },
  food: { icon: '🥣', title: '辅食', bg: '#fffbe6' },
};

Component({
  properties: {
    type: { type: String, value: 'feeding' },
    summary: { type: String, value: '' },
    time: { type: String, value: '' },
  },
  data: { icon: '🍼', title: '记录', bg: '#fff0f5' },
  observers: {
    type(t) {
      const m = ICON_MAP[t] || ICON_MAP.feeding;
      this.setData({ icon: m.icon, title: m.title, bg: m.bg });
    },
  },
});
