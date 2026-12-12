/*
 * Screen stack, dialogs (menu, confirm, PIN, text input), toast and the version ribbon.
 * Copyright (c) Moh-F. All rights reserved.
 */
(function (g) {
  'use strict';
  var FA = g.FA = g.FA || {};
  var U = FA.U, h = U.h, t = FA.t;

  var UI = {};
  var stack = [];
  var layers = [];
  var editing = null;

  UI.root = function () { return document.getElementById('screens'); };
  UI.layersEl = function () { return document.getElementById('layers'); };
  UI.top = function () { return stack[stack.length - 1] || null; };
  UI.stack = function () { return stack.slice(); };
  UI.topLayer = function () { return layers[layers.length - 1] || null; };

  function show(s) { s.el.classList.add('on'); if (s.show) s.show(); }
  function hide(s) { if (s.hide) s.hide(); s.el.classList.remove('on'); }

  UI.push = function (s) {
    var cur = UI.top();
    if (cur) hide(cur);
    stack.push(s);
    if (!s.el.parentNode) UI.root().appendChild(s.el);
    show(s);
    return s;
  };
  UI.pop = function () {
    if (stack.length <= 1) return false;
    var s = stack.pop();
    hide(s);
    if (s.destroy) s.destroy();
    U.remove(s.el);
    var cur = UI.top();
    if (cur) show(cur);
    return true;
  };
  /** Replaces the whole stack (e.g. splash → shell). */
  UI.reset = function (s) {
    while (stack.length) { var x = stack.pop(); hide(x); if (x.destroy) x.destroy(); U.remove(x.el); }
    UI.push(s);
  };
  UI.replace = function (s) {
    var x = stack.pop();
    if (x) { hide(x); if (x.destroy) x.destroy(); U.remove(x.el); }
    UI.push(s);
  };
  /** Removes a screen anywhere in the stack. */
  UI.drop = function (s) {
    var i = stack.indexOf(s);
    if (i < 0) return;
    if (i === stack.length - 1) { UI.pop(); return; }
    stack.splice(i, 1);
    if (s.destroy) s.destroy();
    U.remove(s.el);
  };

  // ---------------------------------------------------------------- key dispatch
  UI.key = function (k) {
    if (editing) { editKey(k); return true; }
    var l = UI.topLayer();
    if (l) { if (!l.key(k) && k === 'back') UI.closeLayer(l); return true; }
    var s = UI.top();
    if (s && s.key && s.key(k)) return true;
    if (k === 'back') { if (!UI.pop() && FA.App) FA.App.askExit(); return true; }
    return false;
  };

  // ---------------------------------------------------------------- text fields (Samsung on-screen keyboard)
  /** Turns an <input> into a remote-friendly field: OK opens the TV keyboard, Done/Back/↑/↓ leave it. */
  UI.field = function (opts) {
    var input = h('input.input' + (opts.ltr ? '.ltr-input' : ''), { type: opts.password ? 'password' : 'text', value: opts.value || '', placeholder: opts.placeholder || '', autocomplete: 'off', spellcheck: 'false' });
    input.classList.add('f');
    if (opts.ltr) input.setAttribute('dir', 'ltr');
    input._ok = function () { UI.edit(input); };
    input.addEventListener('keydown', function (ev) { if (ev.keyCode === 13 && editing === input) { ev.preventDefault(); UI.endEdit(); if (opts.onDone) opts.onDone(input.value); } });
    var inner = opts.mask ? UI.mask(input, opts.mask) : input;
    if (opts.onInput) input.addEventListener('input', function () { opts.onInput(input.value); });
    var box = h('div.field', opts.label ? h('label', { text: opts.label }) : null, inner);
    box.input = input;
    return box;
  };
  /**
   * Code field (FA.CodeMask): only the allowed characters, upper case, dashes by themselves, and the rest of the shape
   * shown faintly behind the text ("1234-____") so it is clear what is still missing. Returns the wrapper to insert.
   */
  UI.mask = function (input, m) {
    var M = FA.CodeMask;
    input.setAttribute('maxlength', String(M.template(m).length));
    input.setAttribute('autocapitalize', 'characters');
    input.setAttribute('dir', 'ltr');
    input.classList.add('ltr-input');
    if (m.digits) input.setAttribute('inputmode', 'numeric');
    input.placeholder = '';
    var typed = h('span.mask-typed'), rest = h('span.mask-rest');
    var ghost = h('div.mask-ghost', typed, rest);
    function apply() {
      var v = input.value, c = v.length;
      try { if (input.selectionStart != null) c = input.selectionStart; } catch (e) { /* ignore */ }
      var f = M.format(m, v);
      if (f !== v) {
        input.value = f;
        try { var p = M.caret(m, M.clean(m, v.slice(0, c)).length); input.setSelectionRange(p, p); } catch (e2) { /* ignore */ }
      }
      typed.textContent = f;
      rest.textContent = M.rest(m, f);
    }
    input.addEventListener('input', apply);
    input._mask = apply;
    apply();
    return h('div.mask-wrap', input, ghost);
  };
  UI.edit = function (input) {
    editing = input;
    input.classList.add('editing');
    input.removeAttribute('readonly');
    try { input.focus(); var v = input.value; input.setSelectionRange(v.length, v.length); } catch (e) { /* ignore */ }
  };
  UI.endEdit = function () {
    if (!editing) return;
    var i = editing;
    editing = null;
    i.classList.remove('editing');
    try { i.blur(); } catch (e) { /* ignore */ }
    var ev = document.createEvent('Event');
    ev.initEvent('change', true, true);
    i.dispatchEvent(ev);
  };
  UI.isEditing = function () { return !!editing; };
  function editKey(k) {
    if (k === 'done' || k === 'cancel' || k === 'back' || k === 'up' || k === 'down') UI.endEdit();
  }

  // ---------------------------------------------------------------- layers
  /** layer: { el, key(k) → bool, onClose } */
  UI.openLayer = function (l) {
    // the app lock stays in front: anything opened while it shows (messages, reminders) goes behind it
    var lk = FA.AppLock && FA.AppLock.layer, li = lk ? layers.indexOf(lk) : -1;
    if (li >= 0 && l !== lk) { layers.splice(li, 0, l); UI.layersEl().insertBefore(l.el, lk.el); return l; }
    layers.push(l);
    UI.layersEl().appendChild(l.el);
    var s = UI.top();
    if (s && s.zones) s.zones.leave();
    if (l.focus) l.focus();
    return l;
  };
  UI.closeLayer = function (l) {
    l = l || UI.topLayer();
    if (!l) return;
    var i = layers.indexOf(l);
    if (i < 0) return;
    layers.splice(i, 1);
    U.remove(l.el);
    FA.F.tip(null);
    if (l.onClose) l.onClose();
    var top = UI.topLayer();
    if (top) { if (top.focus) top.focus(); }
    else { var s = UI.top(); if (s && s.refocus) s.refocus(); else if (s && s.zones) s.zones.enter(); }
  };
  UI.closeAll = function () { while (layers.length) UI.closeLayer(); };

  function dialogLayer(box, group, opts) {
    var scrim = h('div.scrim', box);
    var l = {
      el: scrim,
      focus: function () { group.focus(null, opts.initial); },
      key: function (k) {
        if (opts.onKey && opts.onKey(k)) return true;
        if (group.key(k)) return true;
        if (k === 'back') { UI.closeLayer(l); return true; }
        return FA.F.isDir(k);
      },
      onClose: opts.onClose
    };
    return l;
  }

  /**
   * items: [{ label, icon, checked (true/false/undefined), value, hint, ok(item), keep }]
   * Closes after a choice unless item.keep.
   */
  UI.menu = function (opts) {
    var wrap = h('div.menu-items');
    var initial = null;
    var box = h('div.menu', opts.title ? h('h3', { text: opts.title, dir: 'auto' }) : null, wrap);
    if (opts.width) box.style.width = opts.width + 'px';
    if (opts.glass) box.classList.add('glass'); // see-through (player menus: the picture stays visible)
    var l;
    (opts.items || []).forEach(function (it) {
      if (!it) return;
      var row = h('div.menu-item.f' + (it.checked ? '.chk-on' : ''),
        opts.checks !== false && it.checked != null ? h('span.chk', { text: it.checked ? '✓' : '' }) : null,
        it.icon ? FA.Theme.icon(it.icon) : null,
        U.mq(it.label, 'grow'),
        it.value != null ? h('span.side-val', { text: it.value, dir: 'auto' }) : null);
      if (it.icon) { var ic = row.querySelector('svg'); ic.style.width = '34px'; ic.style.height = '34px'; ic.style.margin = '0 18px'; }
      if (it.disabled) row.classList.add('disabled');
      row._ok = function () {
        if (!it.keep) UI.closeLayer(l);
        if (it.ok) it.ok(it);
      };
      if (it.long) row._long = function () { UI.closeLayer(l); it.long(it); };
      if (it.checked && !initial) initial = row;
      wrap.appendChild(row);
    });
    var group = new FA.F.Group({ el: wrap, margin: 80 });
    l = dialogLayer(h('div', { style: { display: 'flex' } }, box), group, { initial: initial, onClose: opts.onClose, onKey: opts.onKey });
    l.el.firstChild.style.display = 'block';
    if (opts.glass) l.el.classList.add('clear');
    if (opts.side) {
      l.el.style.justifyContent = (opts.side === 'end') === FA.I18n.rtl() ? 'flex-start' : 'flex-end';
      l.el.style.padding = '0 60px';
    }
    return UI.openLayer(l);
  };

  /** Simple choice list with the current value checked. options: [[value,label]…] */
  UI.choose = function (title, options, current, onPick) {
    return UI.menu({
      title: title,
      items: options.map(function (o) {
        return { label: o[1], checked: o[0] === current, ok: function () { onPick(o[0]); } };
      })
    });
  };

  UI.dialog = function (opts) {
    var actions = h('div.actions');
    var body = h('div.scroll');
    if (opts.msg) body.appendChild(h('div.msg', { text: opts.msg, dir: 'auto' }));
    if (opts.content) body.appendChild(opts.content);
    var box = h('div.dialog', opts.title ? h('h2', { text: opts.title, dir: 'auto' }) : null, body, actions);
    if (opts.width) box.style.width = opts.width + 'px';
    var l;
    var initial = null;
    (opts.buttons || []).forEach(function (b, i) {
      var btn = h('div.btn.f' + (b.primary ? '.primary' : ''), { text: b.label });
      btn._ok = function () { if (b.keep) { b.ok && b.ok(); return; } UI.closeLayer(l); if (b.ok) b.ok(); };
      if (b.primary || (opts.focusButton === i)) initial = btn;
      actions.appendChild(btn);
    });
    var group = new FA.F.Group({ el: box, margin: 60 });
    if (opts.initial) initial = opts.initial;
    l = dialogLayer(box, group, { initial: initial, onClose: opts.onClose, onKey: opts.onKey });
    l.group = group;
    l.box = box;
    return UI.openLayer(l);
  };

  UI.confirm = function (title, msg, okLabel, onOk, danger) {
    return UI.dialog({
      title: title, msg: msg,
      buttons: [{ label: okLabel || t('action_ok'), primary: !danger, ok: onOk }, { label: t('action_cancel') }],
      focusButton: danger ? 1 : 0
    });
  };

  UI.alert = function (title, msg) { return UI.dialog({ title: title, msg: msg, buttons: [{ label: t('action_ok'), primary: true }] }); };

  /** Text prompt: { title, label, value, ltr, password, placeholder, mask (FA.CodeMask.*), okLabel, onOk(value) } */
  UI.prompt = function (opts) {
    var f = UI.field({ label: opts.label, value: opts.value, ltr: opts.ltr, password: opts.password, placeholder: opts.placeholder, mask: opts.mask });
    f.style.minWidth = '900px';
    var l = UI.dialog({
      title: opts.title, msg: opts.msg, content: f, initial: f.input,
      buttons: [{ label: opts.okLabel || t('action_save'), primary: true, ok: function () { opts.onOk(f.input.value); } }, { label: t('action_cancel') }]
    });
    setTimeout(function () { UI.edit(f.input); }, 120);
    return l;
  };

  /** PIN pad: digits from the remote or the on-screen pad. { title, length (min), onOk(pin) → true to close } */
  /**
   * PIN pad keys: digits, delete and OK as drawn icons (the TV fonts have no ⌫, it showed as an empty box).
   * key(d) gets '0'…'9', 'del' or 'ok'. Shared by UI.pin and the app lock (js/applock.js).
   */
  UI.pinKeys = function (pad, key) {
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'].forEach(function (d) {
      var b = d === 'del' ? h('div.btn.f.pin-icon', FA.Theme.icon('backspace')) : d === 'ok' ? h('div.btn.f.pin-icon', FA.Theme.icon('check')) : h('div.btn.f', { text: d });
      if (d === 'del') b.setAttribute('dir', 'ltr');
      b._ok = function () { key(d); };
      pad.appendChild(b);
    });
  };
  /** As many boxes as the PIN has digits (len, 0 = not known: at least 4, one more per digit typed). */
  UI.pinDots = function (dots, typed, len) {
    U.clear(dots);
    var n = len >= 4 ? len : Math.max(4, typed);
    for (var i = 0; i < n; i++) dots.appendChild(h('span' + (i < typed ? '.on' : '')));
  };

  /** PIN pad: digits from the remote or the on-screen pad. { title, min, len (digits of the PIN to check: that many boxes, checked at the last one), auto, onOk(pin) → false = wrong } */
  UI.pin = function (opts) {
    var pin = '';
    var len = opts.len >= 4 ? opts.len : 0;
    var max = len || 8, min = len || opts.min || 4;
    var dots = h('div.pin-dots');
    var err = h('div.msg', { style: { textAlign: 'center', minHeight: '34px', margin: '0' } });
    function draw() { UI.pinDots(dots, pin.length, len); }
    var pad = h('div.pin-pad');
    var l;
    function submit() {
      if (pin.length < min) return;
      var r = opts.onOk(pin);
      if (r === false) { err.textContent = t('pin_wrong'); pin = ''; draw(); return; }
      UI.closeLayer(l);
    }
    function add(d) { if (pin.length < max) { pin += d; err.textContent = ''; draw(); if ((len || opts.auto) && pin.length === min) submit(); } }
    UI.pinKeys(pad, function (d) { if (d === 'del') { pin = pin.slice(0, -1); draw(); } else if (d === 'ok') submit(); else add(d); });
    draw();
    var content = h('div', dots, err, pad);
    l = UI.dialog({
      title: opts.title || t('pin_enter'), content: content, width: 640, initial: pad.children[4],
      onKey: function (k) {
        if (/^\d$/.test(k)) { add(k); return true; }
        return false;
      }
    });
    return l;
  };

  /** Runs then() directly, or after the PIN when locked and not yet unlocked this session. */
  UI.guarded = function (locked, then) {
    if (!locked || FA.Store.unlocked || !FA.Store.hasPin()) { then(); return; }
    UI.pin({
      auto: false, len: FA.Store.s.pinLen,
      onOk: function (p) {
        if (!FA.Store.checkPin(p)) return false;
        FA.Store.unlocked = true;
        setTimeout(then, 0);
        return true;
      }
    });
  };

  // ---------------------------------------------------------------- toast, busy, ribbon
  var toastEl = null, toastT = null;
  UI.toast = function (text, ms) {
    if (!toastEl) { toastEl = h('div.toast'); UI.layersEl().appendChild(toastEl); }
    toastEl.textContent = text;
    toastEl.style.opacity = '1';
    toastEl.style.display = 'block';
    UI.layersEl().appendChild(toastEl);
    clearTimeout(toastT);
    toastT = setTimeout(function () { toastEl.style.opacity = '0'; setTimeout(function () { toastEl.style.display = 'none'; }, 300); }, ms || 2600);
  };

  UI.spinner = function (text) {
    return h('div.loading', h('div.spinner'), text ? h('div.muted', { text: text, style: { marginTop: '18px' } }) : null);
  };

  var ribbon = null;
  UI.ribbon = function () {
    if (!ribbon) { ribbon = h('div.ribbon', { text: 'v' + FA.VERSION }); document.getElementById('stage').appendChild(ribbon); }
    ribbon.style.display = FA.Store.s.showRibbon ? 'block' : 'none';
  };

  FA.UI = UI;
})(typeof window !== 'undefined' ? window : global);
