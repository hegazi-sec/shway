// Runs all screens as one app: tabs keep their place, pages slide in, Back goes where you came from, one language, one theme and one bag for everything.
(() => {
  // PHONE: inside the Android app (android/ gives the page the object Phone) or opened from an iPhone's home screen. There the app fills any screen and remembers the customer
  const PHONE = 'Phone' in window || navigator.standalone === true || matchMedia('(display-mode: standalone)').matches, SHOP = window.SHWAY;
  const $ = (s) => document.querySelector(s), app = $('#app'), sys = $('#sys'), root = document.documentElement;
  const TABS = ['Main', 'Drops', 'Bag', 'You', 'Search', 'SearchPhoto'];
  const fonts = $('link[media=print]'), put = () => { fonts.media = 'all'; }; fonts.sheet ? put() : fonts.addEventListener('load', put); // the app does not wait for its fonts: on a bad connection it starts without them
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let dark = false, ar = false, tabs = {}, stack = [], busy = null, scale = 1, inside = false; // ar = Arabic, read from right to left; busy = the slide that is running; inside = past the welcome screen
  const kind = () => (ar ? 'Ar' : '') + (dark ? 'Dark' : ''), top = () => stack[stack.length - 1], scroller = (v) => v.el.querySelector('[data-scroll]');

  // a view is one screen that stays alive while it is in the stack; it can be painted again in the other language or theme without losing its place
  const paint = (v) => {
    const was = v.host && v.host.__c.state, y = v.host && scroller(v) ? scroller(v).scrollTop : 0;
    if (v.host) v.host.remove(); v.host = document.createElement('div'); v.el.append(v.host); v.kind = kind();
    DC.mount(v.host, v.name + v.kind, v.props);
    if (was) { v.host.__c.state = { ...was }; v.host.__c.forceUpdate(); if (y) scroller(v).scrollTop = y; }
    return v;
  };
  const make = (name, props = {}) => { const el = document.createElement('div'); el.className = 'view off'; el.inert = true; app.append(el); return paint({ name, el, props }); };
  const tab = (name) => tabs[name] ??= make(name);

  async function show(next, how = 'cut') { // how: cut, push (comes in from the right, in Arabic from the left) or pop (leaves the way it came)
    const from = top(), to = next[next.length - 1]; if (to.kind !== kind()) paint(to); else to.host.__c.forceUpdate(); stack = next; // the bag may have changed while it was away
    if (to.name === 'Main') inside = true; save();
    if (from !== to) {
      to.el.classList.remove('off'); to.el.inert = false;
      if (from && how !== 'cut' && !calm.matches) {
        setTimeout(tint, 200); const push = how === 'push', over = push ? to : from, under = push ? from : to, o = { duration: 380, easing: 'cubic-bezier(.32,.72,0,1)', direction: push ? 'normal' : 'reverse' };
        over.el.style.zIndex = 2; const back = under.el.animate([{ transform: 'none', filter: 'brightness(1)' }, { transform: `translateX(${ar ? 28 : -28}%)`, filter: 'brightness(.88)' }], o);
        const slide = over.el.animate([{ transform: `translateX(${ar ? -100 : 100}%)` }, { transform: 'none' }], o);
        await (busy = Promise.race([slide.finished.catch(() => {}), new Promise((r) => setTimeout(r, 600))])); slide.cancel(); back.cancel(); over.el.style.zIndex = ''; busy = null; // a window in the background pauses slides, so never wait for one forever
      }
      if (from) { from.el.classList.add('off'); from.el.inert = true; }
    }
    for (const v of [...app.children]) if (!stack.some((s) => s.el === v) && !Object.values(tabs).some((s) => s.el === v)) v.remove();
    tint();
  }

  function go(a) {
    const m = a.getAttribute('href').match(/^(\w+?)(Ar)?(Dark)?\.dc\.html$/); if (!m || !top().el.contains(a)) return; // a second tap on a screen that is already leaving
    if (busy) return busy.then(() => setTimeout(() => go(a)));
    const here = top(), [id, v] = (a.dataset.p || '').split(':'), name = m[1] === 'Product' && id && id !== 'lamp' ? 'Item' : m[1]; // the lamp has a page of its own
    if (!!m[2] !== ar || !!m[3] !== dark) { look(!!m[3], !!m[2]); if (name === here.name) return; }
    if (/^(Back|رجوع)/.test(a.getAttribute('aria-label') || '') && stack.length > 1) return show(stack.slice(0, -1), 'pop');
    if (TABS.includes(name)) { if (tabs[name] === here) return scroller(here)?.scrollTo({ top: 0, behavior: 'smooth' });
      if (name === 'Bag' && stack.length > 1) { const i = stack.indexOf(tabs.Bag); return i < 0 ? show([...stack, tab('Bag')], 'push') : show(stack.slice(0, i + 1), 'pop'); } // a look into the bag from a product: Back returns to it
      return show([tab(name)], here.name === 'Welcome' ? 'push' : 'cut'); }
    if (name === 'Welcome') { tabs = {}; return show([make(name)], 'push').then(() => { SHOP.start(); inside = false; save(); }); } // signed out: everything begins again
    if (name === 'Orders' && /^Checkout/.test(here.name)) return show([tab('You'), make('Orders')], 'push'); // the order is placed: Back must not lead into the checkout again
    show([...stack, make(name, { id, v: id ? Number(v || 0) : undefined, list: a.dataset.l, buy: a.dataset.p })], 'push');
  }
  /** The phone's own Back. false = nowhere left to go, so the phone may close the app. */
  function back() {
    if (busy) return true; const here = top(), open = [...here.el.querySelectorAll('[aria-label^="Close "],[aria-label^="إغلاق "]')].find((e) => e.getClientRects().length);
    if (open) { open.click(); return true; }
    if (stack.length > 1) { show(here.host.__c.state.placed ? [tab('Main')] : stack.slice(0, -1), 'pop'); return true; } // an order that is placed cannot be placed again
    if (!inside || here.name === 'Main') return false; show([tab('Main')]); return true;
  }
  app.addEventListener('click', (e) => { const a = e.target.closest('a[href]'); if (a) { e.preventDefault(); go(a); } });

  const V = Object.entries(SHOP.P).map(([k, p]) => k + p.c.length).join('.'); // what the phone remembers counts as long as the products and their colours are the same
  const save = () => { if (PHONE) try { localStorage.shway = JSON.stringify({ v: V, dark, ar, home: inside, shop: SHOP.s }); } catch {} };
  function look(isDark, isAr) { dark = isDark; ar = isAr; root.classList.toggle('dark', dark); root.lang = ar ? 'ar' : 'en'; $('#theme').textContent = dark ? 'Light mode' : 'Dark mode'; $('#lang').textContent = ar ? 'English' : 'العربية'; if (stack.length && top().kind !== kind()) paint(top()); tint(); save(); }
  function start(was = {}) { app.replaceChildren(); tabs = {}; stack = []; busy = null; inside = false; SHOP.start(was.shop); show([was.home ? tab('Main') : make('Welcome')]); } // was = what the phone remembers

  // the clock and battery turn white on dark ground, like iOS does
  let asked = 0, told = ''; const tint = () => { asked ||= requestAnimationFrame(() => {
    asked = 0; const v = top(); if (!v) return; const time = v.name === 'Welcome' ? '8:03' : '8:04'; $('#clock').textContent = ar ? time.replace(/\d/g, (n) => '٠١٢٣٤٥٦٧٨٩'[n]) : time; sys.classList.toggle('ar', ar);
    const r = $('#phone').getBoundingClientRect(), light = (c) => .299 * c[0] + .587 * c[1] + .114 * c[2] > 140;
    // the colour at a point of the screen, looking through glass; pictures count as light
    const at = (x, y, seePictures) => { const c = [0, 0, 0]; let left = 1; for (const e of document.elementsFromPoint(r.left + x * scale, y)) { if (!app.contains(e)) break; if (seePictures && e.localName === 'img') return [255, 255, 255]; const b = getComputedStyle(e).backgroundColor.match(/[\d.]+/g).map(Number), a = left * (b[3] ?? 1); c.forEach((_, i) => { c[i] += a * b[i]; }); left -= a; if (left < .02) break; } return c.map((n, i) => Math.round(n + left * (dark ? [10, 13, 30] : [255, 255, 255])[i])); };
    sys.style.color = light(at(62, r.top + 32 * scale, true)) ? '#0A1033' : '#FFFFFF';
    if (root.classList.contains('real')) { const [a, b] = [at(6, 2), at(6, innerHeight - 2)], hex = (c) => '#' + c.map((n) => n.toString(16).padStart(2, '0')).join(''), say = [hex(a), light(a), hex(b), light(b)]; if (say.join() !== told) { told = say.join(); $('meta[name=theme-color]').content = say[0];
      if (PHONE) { root.style.background = document.body.style.background = say[window.Phone ? 2 : 0]; window.Phone?.bars(...say); } // the phone's bars take the colour of the screen; an iPhone paints the strip behind its clock with the page's ground
      else { document.querySelectorAll('.edge').forEach((e) => e.remove()); document.body.insertAdjacentHTML('beforeend', `<i class="edge" style="top:0;background:${say[0]}"></i><i class="edge" style="bottom:0;background:${say[2]}"></i>`); } // Safari colours its strips above and below the page after what stands still at the edges, but looks at each element only once: a new colour needs a new element
    } }
  }); };
  app.addEventListener('scroll', tint, true); new MutationObserver(tint).observe(app, { subtree: true, childList: true, attributes: true });

  // on a computer the app sits in an iPhone; on a phone it fills the screen. tall = the height without the keyboard
  let wide = 0, tall = 0; const fit = () => {
    const high = root.clientHeight; if (innerWidth !== wide) { wide = innerWidth; tall = 0; } tall = Math.max(tall, high); // not innerHeight: on an iPhone that changes with the keyboard, which lies over the page
    const real = PHONE || wide <= 520; scale = real ? Math.min(wide / 402, tall / 560) : Math.min((high - 40) / 892, (wide - 376) / 420, 1.3); // 560: a tablet or an unfolded phone shows at least this much; 376: room for the buttons beside it
    root.classList.toggle('real', real); root.classList.toggle('typing', real && high < tall - 120 && !!document.activeElement?.matches('input'));
    root.style.setProperty('--s', scale); root.style.setProperty('--h', (real ? high / scale : 874) + 'px'); root.style.setProperty('--x', real ? (wide - 402 * scale) / 2 + 'px' : '0px'); tint();
  };
  addEventListener('resize', fit); visualViewport?.addEventListener('resize', fit); // when it opens from the home screen, an iPhone first gives the page the whole screen and takes the strip with the clock away a moment later. Only visualViewport says so
  addEventListener('focusout', () => { if (PHONE) setTimeout(() => scrollTo(0, 0), 120); }); // iPhones can leave the page pushed up when the keyboard closes. Not at once: the tap that closed it must still find its button

  // a swipe from the edge where the page came in from goes back, as on an iPhone (Android has its own and calls back())
  let edge = null; app.addEventListener('touchstart', (e) => { const t = e.touches[0]; edge = !window.Phone && e.touches.length === 1 && (ar ? innerWidth - t.clientX : t.clientX) < 24 && !reach(e.target, true)?.scrollLeft ? t : null; }, { passive: true }); // a row of pictures that can still move back does that first
  app.addEventListener('touchend', (e) => { const t = e.changedTouches[0]; if (edge && stack.length > 1 && (ar ? edge.clientX - t.clientX : t.clientX - edge.clientX) > 70 && Math.abs(t.clientY - edge.clientY) < 60) back(); edge = null; });

  // a mouse drags the screen like a finger
  let d = null, dragged = false;
  const reach = (e, side) => { for (; e && e !== app; e = e.parentElement) { const s = getComputedStyle(e); if (side ? /auto|scroll/.test(s.overflowX) && e.scrollWidth > e.clientWidth + 1 : /auto|scroll/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 1) return e; } };
  const settle = (g) => { // keep gliding, then stop on a card if this row stops on cards
    if (Math.abs(g.v) > .4 && !calm.matches) { g.el[g.side ? 'scrollLeft' : 'scrollTop'] -= g.v; g.v *= .95; g.raf = requestAnimationFrame(() => settle(g)); return; }
    if (g.side && g.snap !== 'none') { const kids = [...g.el.children].flatMap((k) => (getComputedStyle(k).scrollSnapAlign === 'none' ? [...k.children] : [k])).filter((k) => getComputedStyle(k).scrollSnapAlign !== 'none'), pad = parseFloat(getComputedStyle(g.el).scrollPaddingLeft) || 0, start = (k) => { const b = k.getBoundingClientRect(); return ar ? b.right : b.left; };
      const off = kids.map((k) => (start(k) - start(g.el)) / scale + (ar ? pad : -pad)).sort((a, b) => Math.abs(a) - Math.abs(b))[0]; if (off && Math.abs(off) < 200) g.el.scrollBy({ left: off, behavior: 'smooth' }); }
    setTimeout(() => { g.el.style.scrollSnapType = ''; }, 420);
  };
  app.addEventListener('pointerdown', (e) => { dragged = false; if (d && d.raf) cancelAnimationFrame(d.raf); d = null; if (e.pointerType === 'mouse' && !e.button && !e.target.closest('input,textarea')) d = { t: e.target, x: e.clientX, y: e.clientY, v: 0 }; });
  addEventListener('pointermove', (e) => {
    if (!d || d.done) return; const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.el) { if (Math.hypot(dx, dy) < 6) return; d.side = Math.abs(dx) > Math.abs(dy); d.el = reach(d.t, d.side); if (!d.el) { d = null; return; } dragged = true; d.snap = getComputedStyle(d.el).scrollSnapType; d.el.style.scrollSnapType = 'none'; }
    d.v = (d.side ? dx : dy) / scale; d.el[d.side ? 'scrollLeft' : 'scrollTop'] -= d.v; d.x = e.clientX; d.y = e.clientY;
  });
  addEventListener('pointerup', () => { if (d && d.el) { d.done = true; settle(d); } else d = null; });
  app.addEventListener('click', (e) => { if (dragged) { dragged = false; e.preventDefault(); e.stopPropagation(); } }, true);
  app.addEventListener('dragstart', (e) => e.preventDefault());

  $('#theme').onclick = () => look(!dark, ar); $('#lang').onclick = () => look(dark, !ar); $('#again').onclick = () => start();
  $('#full').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen?.()?.catch(() => {}));
  $('#full').hidden = !document.fullscreenEnabled;
  let was = {}; if (PHONE) try { const w = JSON.parse(localStorage.shway); if (w.v === V) was = w; } catch {} // nothing kept yet, or by a version with other products
  SHOP.changed = save; fit(); look(was.dark ?? (PHONE ? matchMedia('(prefers-color-scheme: dark)').matches : /dark/.test(location.hash)), was.ar ?? (was.home === 'HomeArabic' || /^ar/.test(navigator.language) || /ar\b/.test(location.hash.replace('dark', '')))); start(was); root.classList.add('on'); window.__ready = true;
  window.demo = { back, get stack() { return stack.map((v) => v.name); }, get dark() { return dark; }, get ar() { return ar; } }; // back: for the Android app, the rest for the test
})();
