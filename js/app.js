var App = {
  data: null,
  cur: 0,
  slideIdx: 0,
  viewMode: 'carousel', // 'carousel' | 'all'
  done: [],
  _hasPicked: false,
  _injectedFaces: {},

  // Dossier tena izy: HebrewFonts/ sy LatinaFonts/ (tsy fonts/ intsony). Habaka = %20.
  DEFAULT_FONT_DEFS: [
    { name: 'Ezra SIL', files: ['HebrewFonts/Ezra%20SIL.ttf', 'HebrewFonts/EzraSIL.ttf'] },
    { name: 'Playpen Variable', files: ['HebrewFonts/Playpen%20Variable.ttf', 'HebrewFonts/PlaypenVariable.ttf'] },
    { name: 'David', files: ['HebrewFonts/David.ttf'] },
    { name: 'Lashon Qodesh', files: ['HebrewFonts/Lashon%20Qodesh.ttf', 'HebrewFonts/LashonQodesh.ttf'] },
    { name: 'Lashon Megilah', files: ['HebrewFonts/Lashon%20Megilah.ttf', 'HebrewFonts/LashonMegilah.ttf'] },
    { name: 'Lashon Pictography', files: ['HebrewFonts/Lashon%20Pictography.ttf', 'HebrewFonts/LashonPictography.ttf'] },
    { name: 'Roboto Condensed Light', files: ['LatinaFonts/RobotoCondensed-Light.ttf', 'LatinaFonts/Roboto%20Condensed%20Light.ttf'] },
    { name: 'Perpetua', files: ['LatinaFonts/Perpetua.ttf'] },
    { name: 'Georgia', files: ['LatinaFonts/Georgia.ttf'] },
    { name: 'Cambria', files: ['LatinaFonts/Cambria.ttf'] }
  ],
  // Defaults ampiasaina rehefa mbola tsy misy tefy voatahiry (lilmod_settings)
  DEFAULT_SETTINGS_FONTS: { he: 'David', pron: 'Roboto Condensed Light', fr: 'Georgia', mg: 'Cambria' },

  init: async function () {
    var on = function (id, ev, fn) {
      var el = document.getElementById(id);
      if (el) el.addEventListener(ev, fn);
    };

    try {
      this.done = JSON.parse(localStorage.getItem('mshm_done') || '[]');
    } catch (e) {
      this.done = [];
    }

    this.loadStoredFonts();
    this.applySettings();
    this.renderStories();

    var self = this;
    window.addEventListener('lilmod-fonts-ready', function () {
      self.loadStoredFonts();
      self.applySettings();
    });

    on('lvlSel', 'change', function (e) {
      Router.setNiveau(e.target.value);
      self.cur = 0;
      self.slideIdx = 0;
      self._hasPicked = false;
      self.renderStories();
      self.load();
    });

    on('catSel', 'change', function (e) {
      Router.setCat(e.target.value);
      self.cur = 0;
      self.slideIdx = 0;
      self._hasPicked = false;
      self.renderStories();
      self.load();
    });

    on('q', 'input', function (e) {
      self.search(e.target.value.trim());
    });

    ['tg-he', 'tg-pron', 'tg-fr', 'tg-mg'].forEach(function (id) {
      on(id, 'change', function () {
        self.applyCols();
      });
    });

    on('btnPickLesson', 'click', function () {
      self.openPopup();
    });
    on('popupClose', 'click', function () {
      self.closePopup();
    });
    on('lessonPopup', 'click', function (e) {
      if (e.target.id === 'lessonPopup') self.closePopup();
    });
    on('popupSearch', 'input', function (e) {
      self.renderPopupList(e.target.value.trim());
    });

    var modeSel = document.getElementById('modeSel');
    if (modeSel) {
      var savedMode = '';
      try {
        savedMode = localStorage.getItem('hebrew_mode') || '';
      } catch (e) {}
      if (savedMode) modeSel.value = savedMode;
      this.applyMode(savedMode || 'auto');
      modeSel.addEventListener('change', function (e) {
        self.applyMode(e.target.value);
      });
    } else {
      this.applyMode('auto');
    }

    await this.load();
  },

  normalizeFontKey: function (s) {
    return String(s || '').toLowerCase().replace(/[\s\-_]+/g, '').replace(/\.[^.]+$/, '');
  },

  injectFontFaceCSS: function (name, src) {
    if (!name || !src) return;
    var key = name + '::' + src.slice(0, 64);
    if (this._injectedFaces[key]) return;
    this._injectedFaces[key] = true;
    var styleEl = document.getElementById('lilmodDynamicFonts');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'lilmodDynamicFonts';
      document.head.appendChild(styleEl);
    }
    var cleanName = String(name).replace(/"/g, '\\"');
    var cleanSrc = (/^(data:|blob:|https?:|\/|\.\.?\/|fonts\/|HebrewFonts\/|LatinaFonts\/|assets\/)/i.test(src) || src.indexOf('url(') === 0)
      ? (src.indexOf('url(') === 0 ? src : 'url("' + src.replace(/"/g, '') + '")')
      : src;
    styleEl.textContent += '\n@font-face { font-family: "' + cleanName + '"; src: ' + cleanSrc + '; font-weight: 100 900; font-style: normal italic; font-display: swap; }';
  },

  registerFontFace: function (name, src) {
    if (!name || !src) return Promise.resolve(false);
    this.injectFontFaceCSS(name, src);
    try {
      var sourceVal = (/^(data:|blob:|https?:|\/|\.\.?\/|fonts\/|HebrewFonts\/|LatinaFonts\/|assets\/)/i.test(src) || src.indexOf('url(') === 0)
        ? (src.indexOf('url(') === 0 ? src : 'url("' + src.replace(/"/g, '') + '")')
        : src;
      var ff = new FontFace(name, sourceVal, { weight: '100 900' });
      return ff.load().then(function (loaded) {
        document.fonts.add(loaded);
        return true;
      }).catch(function () {
        return false;
      });
    } catch (e) {
      return Promise.resolve(false);
    }
  },

  registerFontCandidates: function (name, files) {
    var self = this;
    if (!files || !files.length) return;
    var idx = 0;
    function tryNext() {
      if (idx >= files.length) return;
      var url = files[idx++];
      self.registerFontFace(name, url).then(function (ok) {
        if (!ok) tryNext();
      });
    }
    tryNext();
  },

  loadStoredFonts: function () {
    var self = this;
    try {
      var stored = JSON.parse(localStorage.getItem('lilmod_fonts') || '[]');
      if (Array.isArray(stored)) {
        stored.forEach(function (f) {
          if (f && f.name && (f.data || f.url)) {
            self.registerFontFace(f.name, f.data || f.url);
          }
        });
      }
    } catch (e) {}

    var bundled = window.__BUNDLED_FONTS || [];
    if (Array.isArray(bundled)) {
      bundled.forEach(function (f) {
        if (!f || !f.name) return;
        var src = f.data || f.url || f.path || f.file || '';
        if (src) {
          self.registerFontFace(f.name, src);
          // Also map canonical name if bundled filename differs in spacing/hyphens
          var nk = self.normalizeFontKey(f.name);
          self.DEFAULT_FONT_DEFS.forEach(function (d) {
            if (self.normalizeFontKey(d.name) === nk && d.name !== f.name) {
              self.registerFontFace(d.name, src);
            }
          });
        }
      });
    }

    this.DEFAULT_FONT_DEFS.forEach(function (d) {
      self.registerFontCandidates(d.name, d.files);
    });
  },

  applyMode: function (mode) {
    document.body.classList.remove('mode-mobile', 'mode-desktop');
    if (mode === 'mobile') document.body.classList.add('mode-mobile');
    else if (mode === 'desktop') document.body.classList.add('mode-desktop');
    try {
      localStorage.setItem('hebrew_mode', mode);
    } catch (e) {}
  },

  renderStories: function () {
    var bar = document.getElementById('storiesBar');
    if (!bar) return;
    var cats = [
      { id: 'grammaire', label: 'Fitsipiteny', icon: '📕' },
      { id: 'conversations', label: 'Karajia', icon: '🎧' },
      { id: 'enigmes', label: 'Sombin-tantara', icon: '📖' }
    ];
    var levels = ['a1', 'a2', 'b1', 'b2', 'c1', 'c2'];

    var html = cats
      .map(function (c) {
        var active = Router.cat === c.id ? ' active' : '';
        return (
          '<button type="button" class="story-item' +
          active +
          '" onclick="App.pickStoryCat(\'' +
          c.id +
          '\')">' +
          '<span class="story-ring"><span class="story-core">' +
          c.icon +
          '</span></span>' +
          '<span class="story-label">' +
          c.label +
          '</span>' +
          '</button>'
        );
      })
      .join('');

    html += '<span class="story-sep" aria-hidden="true"></span>';

    html += levels
      .map(function (lv) {
        var active = Router.niveau === lv ? ' active' : '';
        return (
          '<button type="button" class="story-item' +
          active +
          '" onclick="App.pickStoryLevel(\'' +
          lv +
          '\')">' +
          '<span class="story-ring"><span class="story-core">' +
          lv.toUpperCase() +
          '</span></span>' +
          '<span class="story-label">' +
          lv.toUpperCase() +
          '</span>' +
          '</button>'
        );
      })
      .join('');

    bar.innerHTML = html;
  },

  pickStoryCat: function (cat) {
    Router.setCat(cat);
    var sel = document.getElementById('catSel');
    if (sel) sel.value = cat;
    this.cur = 0;
    this.slideIdx = 0;
    this._hasPicked = false;
    this.renderStories();
    this.load();
  },

  pickStoryLevel: function (lvl) {
    Router.setNiveau(lvl);
    var sel = document.getElementById('lvlSel');
    if (sel) sel.value = lvl;
    this.cur = 0;
    this.slideIdx = 0;
    this._hasPicked = false;
    this.renderStories();
    this.load();
  },

  applySettings: function () {
    var s = null;
    try {
      s = JSON.parse(localStorage.getItem('lilmod_settings') || 'null');
    } catch (e) {}
    if (!s) {
      // Tsy misy tefy voatahiry: ampiharo ny defaults mba tsy hiverina amin'ny Frank Ruhl/Inter
      var d = this.DEFAULT_SETTINGS_FONTS || {};
      var r0 = document.documentElement.style;
      if (d.he) r0.setProperty('--font-hebrew', "'" + d.he + "', serif");
      if (d.pron) r0.setProperty('--font-pron', "'" + d.pron + "', sans-serif");
      if (d.fr) r0.setProperty('--font-fr', "'" + d.fr + "', sans-serif");
      if (d.mg) r0.setProperty('--font-mg', "'" + d.mg + "', sans-serif");
      return;
    }

    var r = document.documentElement.style;
    if (s.brand) r.setProperty('--brand', s.brand);
    if (s.bg) r.setProperty('--bg', s.bg);
    if (s.card) r.setProperty('--card', s.card);

    var safeFont = function (name, fallback) {
      if (!name) return null;
      return "'" + String(name).replace(/'/g, "\\'") + "', " + fallback;
    };

    if (s.he) {
      r.setProperty('--he-color', s.he.color || '#b45309');
      r.setProperty('--he-size', (s.he.size || 26) + 'px');
      r.setProperty('--he-style', s.he.style || 'normal');
      r.setProperty('--he-weight', s.he.weight || '700');
      var heStack = safeFont(s.he.font, 'serif');
      if (heStack) r.setProperty('--font-hebrew', heStack);
    }
    if (s.pron) {
      r.setProperty('--pron-color', s.pron.color || '#334155');
      r.setProperty('--pron-size', (s.pron.size || 15) + 'px');
      r.setProperty('--pron-style', s.pron.style || 'italic');
      r.setProperty('--pron-weight', s.pron.weight || '400');
      var pronStack = safeFont(s.pron.font, 'sans-serif');
      if (pronStack) r.setProperty('--font-pron', pronStack);
    }
    if (s.fr) {
      r.setProperty('--fr-color', s.fr.color || '#1a2233');
      r.setProperty('--fr-size', (s.fr.size || 15) + 'px');
      r.setProperty('--fr-style', s.fr.style || 'normal');
      r.setProperty('--fr-weight', s.fr.weight || '400');
      var frStack = safeFont(s.fr.font, 'sans-serif');
      if (frStack) r.setProperty('--font-fr', frStack);
    }
    if (s.mg) {
      r.setProperty('--mg-color', s.mg.color || '#1a2233');
      r.setProperty('--mg-size', (s.mg.size || 15) + 'px');
      r.setProperty('--mg-style', s.mg.style || 'normal');
      r.setProperty('--mg-weight', s.mg.weight || '400');
      var mgStack = safeFont(s.mg.font, 'sans-serif');
      if (mgStack) r.setProperty('--font-mg', mgStack);
    }

    document.body.classList.toggle('dark', s.theme === 'dark');

    if (s.cols) {
      if (document.getElementById('tg-pron')) document.getElementById('tg-pron').checked = !!s.cols.pron;
      if (document.getElementById('tg-he')) document.getElementById('tg-he').checked = !!s.cols.he;
      if (document.getElementById('tg-fr')) document.getElementById('tg-fr').checked = !!s.cols.fr;
      if (document.getElementById('tg-mg')) document.getElementById('tg-mg').checked = !!s.cols.mg;
    }

    if (s.showWelcome === false && document.getElementById('welcome')) {
      document.getElementById('welcome').style.display = 'none';
    }
  },

  applyCols: function () {
    var pairs = [
      ['.he-col', 'tg-he'],
      ['.pron-col', 'tg-pron'],
      ['.fr-col', 'tg-fr'],
      ['.mg-col', 'tg-mg']
    ];
    pairs.forEach(function (p) {
      var cb = document.getElementById(p[1]);
      var show = cb ? cb.checked : true;
      document.querySelectorAll(p[0]).forEach(function (e) {
        e.style.display = show ? '' : 'none';
      });
    });
  },

  esc: function (s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  },

  speak: function () {
    return;
  },

  speakAll: function () {
    return;
  },

  colClass: function (h) {
    h = (h || '').toLowerCase();
    if (h.indexOf('breu') > -1 || h.indexOf('texte') > -1 || h.indexOf('verset') > -1 || h === 'he') return 'he-col';
    if (h.indexOf('translitt') > -1 || h.indexOf('analyse') > -1 || h.indexOf('prononciation') > -1 || h.indexOf('fanononana') > -1) return 'pron-col';
    if (h.indexOf('malagasy') > -1 || h.indexOf('dikanteny') > -1) return 'mg-col';
    return 'fr-col';
  },

  colCellClass: function (h) {
    h = (h || '').toLowerCase();
    if (h.indexOf('breu') > -1 || h.indexOf('texte') > -1 || h.indexOf('verset') > -1) return 'he-cell he-col';
    if (h.indexOf('translitt') > -1 || h.indexOf('analyse') > -1 || h.indexOf('prononciation') > -1 || h.indexOf('fanononana') > -1) return 'pron pron-col';
    if (h.indexOf('malagasy') > -1 || h.indexOf('dikanteny') > -1) return 'col-mg mg-col';
    return 'col-fr fr-col';
  },

  currentList: function () {
    if (!this.data) return [];
    if (Router.cat === 'grammaire') return this.data.lessons || [];
    if (Router.cat === 'conversations') return this.data.topics || [];
    return this.data.qriyah || [];
  },

  load: async function () {
    var errBox = document.getElementById('loadError');
    try {
      this.data = await Router.load();
      errBox.style.display = 'none';
    } catch (e) {
      errBox.style.display = 'block';
      errBox.textContent =
        'Tsy hita ny lesona (' +
        e.message +
        '). Hamarino fa ao anaty dossier iray ihany ny index.html sy ny dossier data/.';
      return;
    }
    if (this._hasPicked) {
      this.openLesson(this.cur);
    } else {
      this.openPopup();
    }
  },

  openPopup: function () {
    var box = document.getElementById('lessonPopup');
    var L = this.currentList();
    var catLabel =
      Router.cat === 'grammaire'
        ? 'Fitsipiteny'
        : Router.cat === 'conversations'
        ? 'Karajia'
        : 'Sombin-tantara';
    document.getElementById('popupTitle').textContent =
      'Fidio ny lesona — ' + catLabel + ' ' + Router.niveau.toUpperCase();
    document.getElementById('popupSub').textContent =
    L.length + ' lesona no ato amin\'ity ambaratonga ity.';
    document.getElementById('popupSearch').value = '';
    this.renderPopupList('');
    box.style.display = 'flex';
  },

  renderPopupList: function (q) {
    var L = this.currentList();
    var self = this;
    q = (q || '').toLowerCase();

    var filtered = L
      .map(function (l, i) {
        return { l: l, i: i };
      })
      .filter(function (x) {
        var title =
          Router.cat === 'grammaire'
            ? x.l.title_fr_clean || x.l.title_fr
            : Router.cat === 'conversations'
            ? x.l.phon
            : x.l.mg_title;
        var he =
          Router.cat === 'grammaire'
            ? x.l.he_title
            : Router.cat === 'conversations'
            ? x.l.he
            : x.l.he_title;
        return !q || (title + ' ' + (he || '')).toLowerCase().indexOf(q) > -1;
      });

    document.getElementById('popupList').innerHTML = filtered.length
      ? filtered
          .map(function (x) {
            var title =
              Router.cat === 'grammaire'
                ? x.l.title_fr_clean || x.l.title_fr
                : Router.cat === 'conversations'
                ? x.l.phon
                : x.l.mg_title;
            var he =
              Router.cat === 'grammaire'
                ? x.l.he_title
                : Router.cat === 'conversations'
                ? x.l.he
                : x.l.he_title;
            return (
              '<button type="button" class="popup-item" onclick="App.pickFromPopup(' +
              x.i +
              ')">' +
              '<strong>' +
              String(x.l.n || x.i + 1).padStart(2, '0') +
              '</strong>' +
              '<span style="flex:1">' +
              self.esc(title) +
              '</span>' +
              '<span class="he-cell" dir="rtl" lang="he">' +
              self.esc(he || '') +
              '</span>' +
              '</button>'
            );
          })
          .join('')
      : '<p>Tsy misy lesona mifanaraka amin\'ny karoka.</p>';
  },

  pickFromPopup: function (i) {
    this._hasPicked = true;
    this.slideIdx = 0;
    this.closePopup();
    this.openLesson(i);
  },

  closePopup: function () {
    document.getElementById('lessonPopup').style.display = 'none';
  },

  setViewMode: function (mode) {
    this.viewMode = mode;
    this.openLesson(this.cur);
  },

  goSlide: function (idx) {
    this.slideIdx = Math.max(0, idx);
    this.openLesson(this.cur);
  },

  buildSlides: function (les) {
    var slides = [];
    var self = this;

    if (Router.cat === 'grammaire') {
      (les.sections || []).forEach(function (s) {
        var badgeTxt =
          s.type === 'introduction'
            ? '📘 Fampidirana'
            : s.type === 'tableau'
            ? '📊 Latabatra'
            : s.type === 'exercice'
            ? '❓ Fanontaniana'
            : '📖 Andininy';
        var body = (s.tables || [])
          .map(function (tb) {
            return self.renderGrammarTable(s.type, tb);
          })
          .join('');
        slides.push({
          title: s.titre,
          badge: badgeTxt,
          html: body
        });
      });
    } else if (Router.cat === 'conversations') {
      var phraseHtml =
        '<div class="table-wrap"><table class="lesson-table"><thead><tr><th>N°</th><th>Malagasy</th><th>Fanononana</th><th>Hebreo</th></tr></thead><tbody>' +
        (les.phrases || [])
          .map(function (p, i) {
            return (
              '<tr><td class="num-cell">' +
              (i + 1) +
              '</td><td class="col-mg mg-col">🇲🇬 ' +
              self.esc(p.mg) +
              '</td><td class="col-pron pron-col">' +
              self.esc(p.phon) +
              '</td><td class="he-cell" dir="rtl" lang="he">' +
              self.esc(p.he) +
              '</td></tr>'
            );
          })
          .join('') +
        '</tbody></table></div>';

      slides.push({
        title: 'Fehezanteny roapolo ho an\'ny karajia',
        badge: '🎧 Karajia',
        html: phraseHtml
      });

      var vocabHtml =
        '<div class="word-grid">' +
        (les.vocabulaires || [])
          .map(function (v) {
            return (
              '<div class="word-card"><div class="he" dir="rtl" lang="he">' +
              self.esc(v.he) +
              '</div><div class="pron">' +
              self.esc(v.phon) +
              '</div><div class="col-mg mg-col">🇲🇬 ' +
              self.esc(v.mg) +
              '</div></div>'
            );
          })
          .join('') +
        '</div>';

      slides.push({
        title: '📚 Voambolana roapolo ho tadidiana',
        badge: '📚 Rakiteny',
        html: vocabHtml
      });
    } else {
      slides.push({
        title: 'Mamakia sombin-tantara mahafinaritra.',
        badge: '📖 Sombin-tantara',
        html:
          '<div class="tabs">' +
          '<button type="button" class="tab" onclick="Quiz.toggleMg(\'mg-box\')">👁️ Aseho / Afeno Malagasy</button>' +
          '<button type="button" class="tab" onclick="Quiz.toggleMg(\'phon-box\')">👁️ Aseho / Afeno Fanononana</button>' +
       
          '<div class="story" dir="rtl" lang="he">' +
          this.esc(les.he_text) +
          '</div>' +
          '<div id="mg-box" class="qa" style="display:none;margin-top:10px"><strong>Malagasy:</strong><br>' +
          this.esc(les.mg_text) +
          '</div>' +
          '<div id="phon-box" class="qa" style="display:none;margin-top:10px"><strong>Fanononana:</strong><br>' +
          this.esc(les.phon_text) +
          '</div>'
      });

      slides.push({
        title: '📚 Voambolana roapolo ho tadidiana',
        badge: '📚 Rakiteny',
        html:
          '<div class="word-grid">' +
          (les.vocabulaire || [])
            .map(function (v) {
              return (
                '<div class="word-card"><div class="he" dir="rtl" lang="he">' +
                self.esc(v.he) +
                '</div><div class="pron">' +
                self.esc(v.phon) +
                '</div><div class="col-mg mg-col">' +
                self.esc(v.mg) +
                '</div></div>'
              );
            })
            .join('') +
          '</div>'
      });
    }

    if (!slides.length) {
      slides.push({ title: 'Lesona', badge: 'ℹ️', html: '<p>Tsy misy votoaty.</p>' });
    }
    return slides;
  },

  openLesson: function (i) {
    this._hasPicked = true;
    this.cur = i;
    var list = this.currentList();
    var les = list[i];
    if (!les) return;

    var slides = this.buildSlides(les);
    if (this.slideIdx >= slides.length) this.slideIdx = 0;

    var mainTitle =
      Router.cat === 'grammaire'
        ? 'Shiur ' + les.n + ' — ' + (les.title_fr_clean || les.title_fr)
        : Router.cat === 'conversations'
        ? 'Lohahevitra ' + les.n + ' — ' + les.phon
        : 'Qriyah ' + String(les.n).padStart(3, '0') + ' — ' + les.mg_title;

    var heTitle =
      Router.cat === 'grammaire'
        ? les.he_title || ''
        : Router.cat === 'conversations'
        ? les.he || ''
        : les.he_title || '';

    var subMeta =
      (Router.cat === 'grammaire'
        ? 'Fitsipiteny'
        : Router.cat === 'conversations'
        ? 'Karajia'
        : 'Sombin-tantara') +
      ' · ' +
      Router.niveau.toUpperCase();

    var html =
      '<div class="ig-post-head">' +
      '<div>' +
      '<h2 class="ig-post-title">' +
      this.esc(mainTitle) +
      '</h2>' +
      (heTitle
        ? '<div class="ig-post-he" dir="rtl" lang="he">' + this.esc(heTitle) + '</div>'
        : '') +
      '<p class="ig-post-sub">' +
      this.esc(subMeta) +
      '</p>' +
      '</div>' +
      '<div class="ig-mode-switch">' +
      '<button type="button" class="ig-pill' +
      (this.viewMode === 'carousel' ? ' active' : '') +
      '" onclick="App.setViewMode(\'carousel\')">🎠 Carousel</button>' +
      '<button type="button" class="ig-pill' +
      (this.viewMode === 'all' ? ' active' : '') +
      '" onclick="App.setViewMode(\'all\')">📜 Lisitra feno</button>' +
      '<button type="button" class="ig-pill" onclick="App.markDone()">✅ Vita</button>' +
      '</div>' +
      '</div>';

    if (this.viewMode === 'carousel') {
      var curSlide = slides[this.slideIdx];
      html +=
        '<div class="carousel-box">' +
        '<div class="section-head" style="padding:16px 20px 0;margin-bottom:0">' +
        '<span class="badge">' +
        this.esc(curSlide.badge) +
        '</span>' +
        '<h3 style="margin:0;font-size:17px">' +
        this.esc(curSlide.title) +
        '</h3>' +
        '<span style="margin-left:auto;font-size:12px;color:var(--muted);font-weight:700">' +
        (this.slideIdx + 1) +
        ' / ' +
        slides.length +
        '</span>' +
        '</div>' +
        '<div class="carousel-stage">' +
        curSlide.html +
        '</div>' +
        '<div class="carousel-bar">' +
        '<button type="button" class="carousel-btn" ' +
        (this.slideIdx === 0 ? 'disabled' : '') +
        ' onclick="App.goSlide(' +
        (this.slideIdx - 1) +
        ')">◀ Teo aloha</button>' +
        '<div class="carousel-dots">' +
        slides
          .map(function (_, idx) {
            return (
              '<button type="button" class="carousel-dot' +
              (idx === App.slideIdx ? ' active' : '') +
              '" aria-label="Slide ' +
              (idx + 1) +
              '" onclick="App.goSlide(' +
              idx +
              ')"></button>'
            );
          })
          .join('') +
        '</div>' +
        '<button type="button" class="carousel-btn" ' +
        (this.slideIdx >= slides.length - 1 ? 'disabled' : '') +
        ' onclick="App.goSlide(' +
        (this.slideIdx + 1) +
        ')">Manaraka ▶</button>' +
        '</div>' +
        '</div>';
    } else {
      html += slides
        .map(function (sl) {
          return (
            '<section class="section">' +
            '<div class="section-head"><span class="badge">' +
            App.esc(sl.badge) +
            '</span><h3 style="margin:0">' +
            App.esc(sl.title) +
            '</h3></div>' +
            sl.html +
            '</section>'
          );
        })
        .join('');
    }

    html +=
      '<div class="nav">' +
      '<button type="button" onclick="App.slideIdx=0;App.openLesson(' +
      Math.max(0, i - 1) +
      ')">⬅️ Lesona teo aloha</button>' +
      '<button type="button" onclick="App.slideIdx=0;App.openLesson(' +
      Math.min(list.length - 1, i + 1) +
      ')">Lesona manaraka ➡️</button>' +
      '</div>';

    document.getElementById('lessonView').innerHTML = html;
    if (document.getElementById('welcome')) {
      document.getElementById('welcome').style.display = 'none';
    }
    this.applySettings();
    this.applyCols();
    window.scrollTo({ top: 0 });
  },

  renderGrammarTable: function (type, tb) {
    var self = this;
    if (!tb || !tb.length) return '';
    var header = tb[0];
    var rows = tb.slice(1);

    if (header.length === 8) {
      var gHtml = '<div class="word-grid">';
      rows.forEach(function (r) {
        for (var k = 0; k < 2; k++) {
          var base = k * 4;
          if (!r[base + 2]) continue;
          gHtml +=
            '<div class="word-card">' +
            '<div class="he" dir="rtl" lang="he">' +
            self.esc(r[base + 2]) +
            '</div>' +
            '<div class="pron">' +
            self.esc(r[base] || '') +
            ' — ' +
            self.esc(r[base + 1] || '') +
            '</div>' +
            '</div>';
        }
      });
      return gHtml + '</div>';
    }

    if (type === 'exercice') {
      var exHtml = '';
      rows.forEach(function (r) {
        var fr = r[1] || '';
        var he = r[2] || '';
        if (fr.indexOf('Question') === 0) {
          exHtml +=
            '<div class="qa"><div><strong>' +
            self.esc(fr) +
            '</strong></div><div class="he-cell" dir="rtl" lang="he">' +
            self.esc(he) +
            '</div></div>';
        } else if (fr.indexOf('ponse') > -1) {
          exHtml +=
            '<div class="qa" style="display:none"><div>' +
            self.esc(fr) +
            '</div><div class="he-cell" dir="rtl" lang="he">' +
            self.esc(he) +
            '</div></div>' +
            '<button type="button" class="tab" onclick="var el=this.previousElementSibling;var h=el.style.display===\'none\';el.style.display=h?\'block\':\'none\';this.textContent=h?\'Afeno ny valiny\':\'Asehoy ny valiny\';">Asehoy ny valiny</button>';
        } else {
          exHtml +=
            '<div class="qa"><div>' +
            self.esc(fr) +
            '</div><div class="he-cell" dir="rtl" lang="he">' +
            self.esc(he) +
            '</div></div>';
        }
      });
      return exHtml;
    }

    if (type === 'versets') {
      return rows
        .map(function (r) {
          return (
            '<div class="verse"><div class="ref">' +
            self.esc(r[0] || '') +
            '</div><div>' +
            self.esc(r[1] || '') +
            '</div><div class="he-cell" dir="rtl" lang="he">' +
            self.esc(r[2] || '') +
            '</div></div>'
          );
        })
        .join('');
    }

    return (
      '<div class="table-wrap"><table class="lesson-table"><thead><tr>' +
      header
        .map(function (h) {
          return '<th class="' + self.colClass(h) + '">' + self.esc(h) + '</th>';
        })
        .join('') +
      '</tr></thead><tbody>' +
      rows
        .map(function (r) {
          return (
            '<tr>' +
            r
              .map(function (c, ci) {
                return (
                  '<td class="' +
                  self.colCellClass(header[ci]) +
                  '">' +
                  self.esc(c) +
                  '</td>'
                );
              })
              .join('') +
            '</tr>'
          );
        })
        .join('') +
      '</tbody></table></div>'
    );
  },

  markDone: function () {
    var id = Router.cat + '-' + Router.niveau + '-' + this.cur;
    if (this.done.indexOf(id) === -1) {
      this.done.push(id);
      localStorage.setItem('mshm_done', JSON.stringify(this.done));
    }
    alert('Voatahiry: vita ity lesona ity.');
  },

  search: async function (q) {
    var box = document.getElementById('searchView');
    if (!q) {
      box.hidden = true;
      return;
    }
    q = q.toLowerCase();
    var out = [];
    var self = this;

    try {
      var g = await Router.loadViaScript(Router.niveau + '/grammaire').catch(async function () {
        var rr = await fetch('data/' + Router.niveau + '/grammaire.json');
        return await rr.json();
      });
      (g.lessons || []).forEach(function (l) {
        (l.sections || []).forEach(function (s) {
          (s.tables || []).forEach(function (tb) {
            tb.slice(1).forEach(function (r) {
              if (r.join(' ').toLowerCase().indexOf(q) > -1) {
                out.push({
                  src: 'Gramatika ' + Router.niveau.toUpperCase() + ' Shiur ' + l.n,
                  he: r[2] || r[1] || '',
                  fr: r[1] || '',
                  phon: ''
                });
              }
            });
          });
        });
      });

      var c = await Router.loadViaScript(Router.niveau + '/conversations').catch(async function () {
        var rr2 = await fetch('data/' + Router.niveau + '/conversations.json');
        return await rr2.json();
      });
      (c.topics || []).forEach(function (t) {
        (t.phrases || []).forEach(function (p) {
          if ((p.phon + ' ' + p.he + ' ' + p.mg).toLowerCase().indexOf(q) > -1) {
            out.push({
              src: 'Karajia ' + Router.niveau.toUpperCase(),
              he: p.he,
              fr: p.mg,
              phon: p.phon
            });
          }
        });
      });
    } catch (e) {}

    box.hidden = false;
    box.innerHTML =
      '<div><h2>Valin\'ny karoka: ' +
      out.length +
      '</h2></div>' +
      out
        .slice(0, 40)
        .map(function (o) {
          return (
            '<div class="result-card"><div class="rc-he" dir="rtl" lang="he">' +
            self.esc(o.he) +
            '</div><div class="pron-col">' +
            self.esc(o.phon || '') +
            '</div><div class="col-mg mg-col">' +
            self.esc(o.fr) +
            '</div><div>' +
            self.esc(o.src) +
            '</div></div>'
          );
        })
        .join('');
  }
};

document.addEventListener('DOMContentLoaded', function () {
  App.init();
});
