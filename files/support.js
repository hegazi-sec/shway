// Local stand-in for the canvas runtime: enough of the .dc.html format to render and test artboards.
// ponytail: whole-tree re-render + index morph, no keyed diffing. Fine for these screens; use React if one ever gets long lists that change order.
// Also runs the live demo: there all screens are already in the page as window.SCREENS (tools/demo.mjs) and demo/player.js decides which one shows.
(() => {
  const HOLE = /\{\{\s*([^}]+?)\s*\}\}/g, WHOLE = /^\s*\{\{\s*([^}]+?)\s*\}\}\s*$/;
  class DCLogic {
    constructor(p) { this.props = p || {}; this.state = {}; }
    setState(p, cb) { const n = typeof p === 'function' ? p(this.state, this.props) : p; this.state = { ...this.state, ...n }; this.__r && this.__r(); cb && cb(); }
    forceUpdate() { this.__r && this.__r(); }
    renderVals() { return {}; }
  }
  window.DCLogic = DCLogic;
  const seen = new Set();
  const err = m => { if (!seen.has(m)) { seen.add(m); console.error(m); } };
  const get = (path, scope) => {
    if (path === 'true') return true; if (path === 'false') return false; if (path === 'null') return null;
    if (/^-?\d+(\.\d+)?$/.test(path)) return +path;
    if (/^(['"]).*\1$/.test(path)) return path.slice(1, -1);
    if (!/^[\w$]+(\.[\w$]+)*$/.test(path)) { err('BAD HOLE (only dotted lookups work): {{' + path + '}}'); return ''; }
    let v = scope; for (const k of path.split('.')) v = v == null ? undefined : v[k];
    if (v === undefined) err('UNDEFINED HOLE {{' + path + '}}');
    return v;
  };
  const fill = (s, scope) => s.replace(HOLE, (_, p) => { const v = get(p, scope); return v == null || v === false ? '' : String(v); });
  // an Arabic screen (its root says lang="ar") shows every number in Arabic digits; Latin words and codes such as SH-20714 stay
  let AR = false; const num = s => AR ? s.replace(/[A-Za-z][\w-]*|\d[\d.,]*/g, m => /^\d/.test(m) ? m.replace(/^(\d),(?=\d{3}(?!\d))/, '$1').replace(/\.(?=\d)/g, '٫').replace(/,(?=\d)/g, '٬').replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]) : m) : s, read = /^(aria-label|alt|placeholder)$/, isAr = l => [...l].some(n => n.lang === 'ar');
  const defs = {};
  async function load(name) {
    if (defs[name]) return defs[name];
    const r = await fetch('./' + name + '.dc.html'); if (!r.ok) { err('IMPORT not found ' + name); return null; }
    return parse(name, new DOMParser().parseFromString(await r.text(), 'text/html'));
  }
  async function parse(name, doc) {
    const x = doc.querySelector('x-dc'), s = doc.querySelector('script[data-dc-script]');
    if (!x) throw Error(name + ': no <x-dc>');
    if (!s) err(name + ': no data-dc-script block');
    x.querySelectorAll(':scope > helmet').forEach(h => { [...h.children].forEach(c => document.head.appendChild(document.importNode(c, true))); h.remove(); });
    let props = {}; try { props = JSON.parse(s?.getAttribute('data-props') || '{}'); } catch (e) { err(name + ': data-props is not valid JSON: ' + e.message); }
    const C = new Function('DCLogic', (s?.textContent || 'class Component extends DCLogic{}') + '\n;return Component;')(DCLogic);
    defs[name] = { C, nodes: [...x.childNodes], props, ar: isAr(x.childNodes) };
    for (const i of x.querySelectorAll('dc-import')) await load(i.getAttribute('name'));
    return defs[name];
  }
  const EV = { ondoubleclick: 'dblclick' };
  function build(n, scope, out) {
    if (n.nodeType === 3) { out.push(document.createTextNode(num(fill(n.nodeValue, scope)))); return; }
    if (n.nodeType !== 1) return;
    const t = n.localName;
    if (t === 'sc-if') { const m = (n.getAttribute('value') || '').match(WHOLE); if (!m) err('sc-if value must be a {{hole}}'); else if (get(m[1], scope)) n.childNodes.forEach(c => build(c, scope, out)); return; }
    if (t === 'sc-for') { const m = (n.getAttribute('list') || '').match(WHOLE), as = n.getAttribute('as') || 'item'; const l = m ? get(m[1], scope) : null; if (!Array.isArray(l)) { err('sc-for list is not an array: ' + n.getAttribute('list')); return; } l.forEach((it, i) => n.childNodes.forEach(c => build(c, { ...scope, [as]: it, $index: i }, out))); return; }
    const e = document.createElementNS(n.namespaceURI, t === 'dc-import' ? 'div' : n.localName);
    if (t === 'dc-import') {
      const p = {}; for (const a of n.attributes) { if (/^(name|hint-)/.test(a.name)) continue; const m = a.value.match(WHOLE); p[a.name.replace(/-(\w)/g, (_, c) => c.toUpperCase())] = m ? get(m[1], scope) : fill(a.value, scope); }
      e.style.display = 'contents'; e.setAttribute('data-import', n.getAttribute('name')); e.__p = p; out.push(e); return;
    }
    e.__h = {};
    for (const a of n.attributes) {
      const m = a.value.match(WHOLE);
      if (/^on/.test(a.name)) { const f = m && get(m[1], scope); if (typeof f !== 'function') err('EVENT ' + a.name + '="' + a.value + '" is not a function'); else e.__h[EV[a.name] || a.name.slice(2)] = f; continue; }
      if (m) {
        const v = get(m[1], scope);
        if (a.name === 'ref') { typeof v === 'function' ? v(e) : v && (v.current = e); continue; }
        if (a.name === 'value' || a.name === 'checked') { e['__' + a.name] = v; if (a.name === 'value') e.setAttribute('value', v ?? ''); else if (v) e.setAttribute('checked', ''); continue; }
        if (/^(aria|data)-/.test(a.name)) { if (v != null) e.setAttribute(a.name, read.test(a.name) ? num(String(v)) : String(v)); continue; }
        if (v === false || v == null) continue; e.setAttribute(a.name, v === true ? '' : read.test(a.name) ? num(String(v)) : String(v));
      } else if (a.namespaceURI) e.setAttributeNS(a.namespaceURI, a.name, a.value); else e.setAttribute(a.name, read.test(a.name) ? num(fill(a.value, scope)) : fill(a.value, scope));
    }
    const kids = []; n.childNodes.forEach(c => build(c, scope, kids)); kids.forEach(k => e.appendChild(k)); out.push(e);
  }
  function hook(e) { for (const k in e.__h || {}) { e.__on ??= {}; const add = ev => { if (!e.__on[ev]) { e.__on[ev] = 1; e.addEventListener(ev, x => e.__h[k] && e.__h[k](x)); } }; if (k === 'change' && !(e.type === 'checkbox' || e.type === 'radio' || e.localName === 'select')) add('input'); else add(k); }
    if ('__value' in e && e.value !== String(e.__value ?? '')) e.value = e.__value ?? ''; if ('__checked' in e) e.checked = !!e.__checked;
    if (e.dataset && e.dataset.import) mount(e, e.dataset.import, e.__p); }
  function adopt(n) { if (n.nodeType === 1) { hook(n); if (!(n.dataset && n.dataset.import)) [...n.childNodes].forEach(adopt); } }
  function morph(host, next) {
    const old = [...host.childNodes];
    next.forEach((b, i) => {
      const a = old[i];
      if (!a) { host.appendChild(b); adopt(b); return; }
      if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName || (a.dataset && a.dataset.import) !== (b.dataset && b.dataset.import)) { host.replaceChild(b, a); adopt(b); return; }
      if (a.nodeType === 3) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
      if (a.nodeType === 1) {
        for (const x of [...a.attributes]) if (!b.hasAttribute(x.name)) a.removeAttribute(x.name);
        for (const x of b.attributes) if (a.getAttribute(x.name) !== x.value) a.setAttribute(x.name, x.value);
        a.__h = b.__h; a.__p = b.__p; for (const k of ['__value', '__checked']) if (k in b) a[k] = b[k];
        if (!(a.dataset && a.dataset.import)) morph(a, [...b.childNodes]); hook(a);
      }
    });
    old.slice(next.length).forEach(n => n.remove());
  }
  const bundled = name => { const b = window.SCREENS && window.SCREENS[name]; if (!b) return; const t = document.createElement('template'); t.innerHTML = b.html; return defs[name] = { C: b.C(DCLogic), nodes: [...t.content.childNodes], ar: isAr(t.content.childNodes) }; };
  function mount(host, name, props) {
    const d = defs[name] || bundled(name); if (!d) return;
    let c = host.__c, first = !c;
    if (!c) { c = host.__c = new d.C(props); if (!c.props) c.props = props; c.__r = () => { const o = []; let v = {}; try { v = c.renderVals() || {}; } catch (e) { err(name + ' renderVals: ' + e.message); } AR = d.ar; d.nodes.forEach(n => build(n, { ...v }, o)); morph(host, o); }; }
    c.props = props || {}; c.__r(); if (first) c.componentDidMount && c.componentDidMount();
  }
  window.DC = { mount };
  addEventListener('DOMContentLoaded', async () => {
    if (window.SCREENS) return;
    try {
      const x = document.querySelector('x-dc'); const name = location.pathname.split('/').pop().replace('.dc.html', '');
      const doc = document.implementation.createHTMLDocument(''); doc.body.appendChild(doc.importNode(x, true)); const s = document.querySelector('script[data-dc-script]'); if (s) doc.body.appendChild(doc.importNode(s, true));
      x.remove(); await parse(name, doc);
      const host = document.createElement('div'); host.id = 'dc-root'; document.body.prepend(host); mount(host, name, {});
    } catch (e) { console.error('RUNTIME ' + e.message); }
    window.__ready = true;
  });
})();
