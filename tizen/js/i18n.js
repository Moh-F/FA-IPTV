/*
 * Languages: Arabic (RTL), English, German. Texts come from the Android app (strings.js is generated).
 * Copyright (c) Moh-F. All rights reserved.
 */
(function (g) {
  'use strict';
  var FA = g.FA = g.FA || {};
  var lang = 'en';

  var I18n = {
    langs: ['ar', 'en', 'de'],
    get lang() { return lang; },

    /** Device language when the user did not pick one. */
    systemLang: function () {
      var l = '';
      try { l = (navigator.language || navigator.userLanguage || '').toLowerCase(); } catch (e) { l = ''; }
      l = l.substring(0, 2);
      return I18n.langs.indexOf(l) >= 0 ? l : 'en';
    },

    set: function (l) {
      lang = I18n.langs.indexOf(l) >= 0 ? l : I18n.systemLang();
      if (typeof document !== 'undefined') {
        document.documentElement.setAttribute('lang', lang);
        document.documentElement.setAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
      }
    },

    rtl: function () { return lang === 'ar'; },

    /** t(name, arg1, arg2…) — "{1}" placeholders; falls back to English, then to the key. */
    t: function (key) {
      var S = FA.STRINGS || {};
      var s = (S[lang] && S[lang][key]) || (S.en && S.en[key]);
      if (s == null) return key;
      for (var i = 1; i < arguments.length; i++) s = s.split('{' + i + '}').join(String(arguments[i]));
      return s;
    }
  };

  FA.I18n = I18n;
  FA.t = I18n.t;
})(typeof window !== 'undefined' ? window : global);
