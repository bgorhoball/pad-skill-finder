import { h, button, owned, saveOwned } from '../ui.js';

export function renderBox(main, db) {
  const box = h('textarea', { id: 'ids', placeholder: '14488, 14470, 13485' });
  box.value = [...owned].sort((a, b) => a - b).join(', ');
  const msg = h('p', { class: 'dim', role: 'status' }, `目前 ${owned.size} 隻`);
  main.replaceChildren(h('section', { class: 'panel' }, h('h1', {}, '我的寵物'),
    h('p', {}, '標記後，搜尋時可以只看你有的。也可以在每隻寵物旁邊按「我有」。'),
    h('label', { for: 'ids' }, '貼上編號，用逗號、空格或換行分隔'), box,
    h('div', { class: 'row' }, button('儲存', () => {
      const ids = [...new Set((box.value.match(/\d+/g) || []).map(Number))];
      const bad = ids.filter(id => !db.byId.has(id));
      owned.clear(); ids.filter(id => db.byId.has(id)).forEach(id => owned.add(id)); saveOwned();
      msg.textContent = `已儲存 ${owned.size} 隻${bad.length ? `；找不到：${bad.slice(0, 10).join('、')}${bad.length > 10 ? '…' : ''}` : ''}`;
    }, 'primary')), msg));
}
