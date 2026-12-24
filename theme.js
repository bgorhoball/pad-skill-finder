// 在畫面出現前套用，避免閃一下另一個顏色
(() => {
  const NAME = { auto: '自動', light: '淺色', dark: '深色' }, NEXT = { auto: 'light', light: 'dark', dark: 'auto' };
  let t = 'auto', timer = 0;
  try { t = localStorage.getItem('theme') || 'auto'; } catch { /* 無法讀取時跟隨系統 */ }
  if (!NAME[t]) t = 'auto';
  const night = matchMedia('(prefers-color-scheme: dark)');
  const apply = () => {
    document.documentElement.style.colorScheme = t === 'auto' ? 'light dark' : t;
    document.querySelector('meta[name=theme-color]').content = t === 'dark' || (t === 'auto' && night.matches) ? '#0f171f' : '#eef2f4';
    const b = document.getElementById('theme');
    if (b) { b.textContent = { auto: '◐', light: '☀\uFE0E', dark: '☾' }[t]; b.title = NAME[t]; b.setAttribute('aria-label', `畫面顏色：${NAME[t]}，按一下切換`); }
  };
  apply();
  night.addEventListener('change', apply);
  addEventListener('DOMContentLoaded', () => {
    apply();
    document.getElementById('theme').addEventListener('click', () => {
      // 按一下換顏色，連按兩下換覺醒圖示，所以要稍等才知道是哪一種
      if (timer) { clearTimeout(timer); timer = 0; dispatchEvent(new Event('toggle-icons')); return; }
      timer = setTimeout(() => { timer = 0; t = NEXT[t]; try { localStorage.setItem('theme', t); } catch { /* 只在這次生效 */ } apply(); }, 300);
    });
  });
})();
