(function () {
  'use strict';
  // No cookies and no IP or personal details are stored.
  function read(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
  function write(key, value) { try { localStorage.setItem(key, value); } catch (e) {} }

  // Your own browser is skipped once you have signed in to the dashboard.
  if (read('ux-ignore') === '1' || navigator.webdriver) return;
  if (location.hostname === 'localhost' || location.protocol === 'file:') return;

  function send(data) {
    fetch('/api/analytics', { method: 'POST', body: JSON.stringify(data), keepalive: true }).catch(function () {});
  }

  var path = location.pathname.replace(/\.html$/, '');
  var page = path === '/' || path === '/index' ? 'Home' : path === '/supporters' ? 'Supporters' : 'Not found';
  var source = 'direct';
  try {
    var host = new URL(document.referrer).hostname;
    source = host === location.hostname ? 'within site' : host;
  } catch (e) {}
  var today = new Date().toISOString().slice(0, 10);
  var newVisitor = read('ux-visit') !== today;
  write('ux-visit', today);
  var width = Math.min(screen.width, screen.height);
  send({ type: 'pageview', page: page, source: source.replace(' ', '-'), newVisitor: newVisitor,
         device: width < 600 ? 'Mobile' : width < 1024 ? 'Tablet' : 'Desktop' });

  var buttons = { 'another-btn': 'generate', 'save-btn': 'save', 'copy-btn': 'copy', 'download-btn': 'download' };
  document.addEventListener('click', function (e) {
    var el = e.target.closest('a, button');
    if (!el) return;
    if (buttons[el.id]) send({ type: buttons[el.id] });
    else if (el.href && el.href.indexOf('patreon.com') !== -1) send({ type: 'patreon' });
  }, true);
  document.addEventListener('submit', function (e) {
    if (e.target.id === 'generator-form') send({ type: 'generate' });
  }, true);
})();
