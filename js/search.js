/* Global lesson search and view restoration. Loaded after app.js and category-header.js. */
(function () {
  var levels = ['a1', 'a2', 'b1', 'b2', 'c1', 'c2'];
  var categories = ['grammaire', 'conversations', 'enigmes'];
  var indexPromise;
  var originalLoad = App.load;
  var originalOpenLesson = App.openLesson;
  var originalInit = App.init;
  var restoringInitialView = true;

  function normalize(value) {
    return String(value == null ? '' : value)
      .normalize('NFD')
      .replace(/[\u0591-\u05C7]/g, '')
      .toLocaleLowerCase();
  }

  function getStrings(value, output) {
    if (typeof value === 'string' || typeof value === 'number') {
      output.push(String(value));
    } else if (Array.isArray(value)) {
      value.forEach(function (item) { getStrings(item, output); });
    } else if (value && typeof value === 'object') {
      Object.keys(value).forEach(function (key) {
        if (key !== 'niveau' && key !== 'type' && key !== 'n') getStrings(value[key], output);
      });
    }
    return output;
  }

  function textFor(object) {
    return getStrings(object, []).join(' ');
  }

  function addRecord(records, item, source, kind) {
    var values = {};
    if (!item || typeof item !== 'object') return;
    Object.keys(item).forEach(function (key) {
      if (typeof item[key] === 'string' || typeof item[key] === 'number') values[key] = String(item[key]);
    });
    if (!Object.keys(values).length) return;
    records.push({ values: values, source: source, kind: kind, searchText: normalize(textFor(item)) });
  }

  function buildRecords(data, level, category) {
    var records = [];
    var levelLabel = level.toUpperCase();

    if (category === 'grammaire') {
      (data.lessons || []).forEach(function (lesson) {
        var source = 'Fitsipiteny ' + levelLabel + ' · Lesona ' + (lesson.n || '');
        addRecord(records, {
          he: lesson.he_title || '',
          fr: lesson.title_fr_clean || lesson.title_fr || '',
          mg: lesson.title_fr_clean || lesson.title_fr || ''
        }, source, 'lesson');
        (lesson.sections || []).forEach(function (section) {
          (section.tables || []).forEach(function (table) {
            (table || []).slice(1).forEach(function (row) {
              addRecord(records, { row: row }, source + ' · ' + (section.titre || ''), 'row');
            });
          });
        });
      });
    } else if (category === 'conversations') {
      (data.topics || []).forEach(function (topic) {
        var source = 'Karajia ' + levelLabel + ' · ' + (topic.phon || topic.he || topic.n || '');
        addRecord(records, { he: topic.he, phon: topic.phon, mg: topic.mg }, source, 'topic');
        (topic.phrases || []).forEach(function (phrase) { addRecord(records, phrase, source, 'phrase'); });
        (topic.vocabulaires || []).forEach(function (word) { addRecord(records, word, source + ' · Voambolana', 'word'); });
      });
    } else {
      (data.qriyah || []).forEach(function (story) {
        var source = 'Tantara ' + levelLabel + ' · ' + (story.mg_title || story.he_title || story.n || '');
        addRecord(records, story, source, 'story');
        (story.vocabulaire || []).forEach(function (word) { addRecord(records, word, source + ' · Voambolana', 'word'); });
      });
    }
    return records;
  }

  async function loadJson(level, category) {
    var path = level + '/' + category;
    try {
      if (Router.loadViaScript) return await Router.loadViaScript(path);
    } catch (e) {}
    var response = await fetch('data/' + path + '.json');
    if (!response.ok) throw new Error('Tsy afaka namaky data/' + path + '.json');
    return response.json();
  }

  function getIndex() {
    if (!indexPromise) {
      indexPromise = Promise.all(levels.reduce(function (jobs, level) {
        categories.forEach(function (category) {
          jobs.push(loadJson(level, category).then(function (data) {
            return buildRecords(data, level, category);
          }).catch(function () { return []; }));
        });
        return jobs;
      }, [])).then(function (groups) {
        return Array.prototype.concat.apply([], groups);
      });
    }
    return indexPromise;
  }

  function highlightFields(record, query) {
    var v = record.values;
    var hebrew = v.he || v.he_title || v.he_text || '';
    var phonetic = v.phon || v.phon_text || '';
    var translation = v.mg || v.fr || v.title_fr || v.title_fr_clean || v.mg_title || v.row || '';
    if (Array.isArray(translation)) translation = translation.filter(Boolean).join(' · ');
    if (!hebrew && !phonetic && !translation) {
      var parts = Object.keys(v).map(function (k) { return v[k]; }).filter(Boolean);
      translation = parts.join(' · ');
    }
    return { he: hebrew, phon: phonetic, translation: translation };
  }

  App.openLesson = function (index) {
    var result = originalOpenLesson.call(this, index);
    if (!restoringInitialView && this._hasPicked) {
      try {
        localStorage.setItem('hli_last_lesson', JSON.stringify({
          category: Router.cat,
          level: Router.niveau,
          index: index,
          viewMode: this.viewMode,
          slideIdx: this.slideIdx
        }));
        localStorage.removeItem('hli_last_search');
      } catch (e) {}
    }
    return result;
  };

  App.search = async function (query) {
    var box = document.getElementById('searchView');
    var lessonView = document.getElementById('lessonView');
    var welcome = document.getElementById('welcome');
    var popup = document.getElementById('lessonPopup');
    query = String(query || '').trim();

    if (!query) {
      box.hidden = true;
      box.innerHTML = '';
      lessonView.style.display = '';
      if (popup) popup.style.display = 'none';
      var savedLesson = null;
      try { savedLesson = JSON.parse(localStorage.getItem('hli_last_lesson') || 'null'); } catch (e) {}
      if (savedLesson && savedLesson.category && savedLesson.level) {
        Router.setCat(savedLesson.category);
        Router.setNiveau(savedLesson.level);
        this.cur = Number(savedLesson.index) || 0;
        this.slideIdx = Number(savedLesson.slideIdx) || 0;
        this.viewMode = savedLesson.viewMode || 'carousel';
        this._hasPicked = true;
        if (document.getElementById('q')) document.getElementById('q').value = '';
        await originalLoad.call(this);
      } else {
        lessonView.innerHTML = '';
        if (welcome) welcome.style.display = '';
        this._hasPicked = false;
      }
      try { localStorage.removeItem('hli_last_search'); } catch (e) {}
      return;
    }

    try { localStorage.setItem('hli_last_search', query); } catch (e) {}
    if (welcome) welcome.style.display = 'none';
    lessonView.style.display = 'none';
    if (popup) popup.style.display = 'none';
    box.hidden = false;
    box.innerHTML = '<p>Karohina manerana ny lesona…</p>';

    var normalizedQuery = normalize(query);
    var records = await getIndex();
    var matches = records.filter(function (record) { return record.searchText.indexOf(normalizedQuery) !== -1; });
    box.innerHTML = '<div><h2>Valin\'ny karoka: ' + matches.length + '</h2></div>' +
      (matches.length ? matches.slice(0, 200).map(function (record) {
        var fields = highlightFields(record, query);
        return '<article class="result-card">' +
          (fields.he ? '<div class="rc-he he-cell" dir="rtl" lang="he">' + App.esc(fields.he) + '</div>' : '') +
          (fields.phon ? '<div class="pron-col">' + App.esc(fields.phon) + '</div>' : '') +
          (fields.translation ? '<div class="col-mg mg-col">' + App.esc(fields.translation) + '</div>' : '') +
          '<small>' + App.esc(record.source) + '</small></article>';
      }).join('') : '<p>Tsy nahitana valiny.</p>');
  };

  App.load = async function () {
    if (!restoringInitialView) return originalLoad.call(this);
    restoringInitialView = false;

    var state = null;
    var savedSearch = '';
    try {
      state = JSON.parse(localStorage.getItem('hli_last_lesson') || 'null');
      savedSearch = localStorage.getItem('hli_last_search') || '';
    } catch (e) {}

    if (state && state.category && state.level) {
      Router.setCat(state.category);
      Router.setNiveau(state.level);
      this.cur = Number(state.index) || 0;
      this.slideIdx = Number(state.slideIdx) || 0;
      this.viewMode = state.viewMode || 'carousel';
      this._hasPicked = true;
    } else {
      this._hasPicked = false;
    }

    var self = this;
    var originalOpenPopup = this.openPopup;
    this.openPopup = function () {};
    await originalLoad.call(this);
    this.openPopup = originalOpenPopup;

    if (savedSearch) {
      var input = document.getElementById('q');
      if (input) input.value = savedSearch;
      await this.search(savedSearch);
    } else if (!state) {
      this.openPopup();
    }
  };

  App.init = function () {
    return originalInit.apply(this, arguments);
  };
})();
