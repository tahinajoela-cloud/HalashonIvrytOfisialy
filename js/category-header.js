/* Split category story buttons into the header; keep level stories in the footer. */
(function () {
  var originalRenderStories = App.renderStories;

  App.renderStories = function () {
    originalRenderStories.call(this);

    var categoryBar = document.getElementById('categoryBar');
    var levelsBar = document.getElementById('storiesBar');
    if (!categoryBar || !levelsBar) return;

    categoryBar.replaceChildren();
    var categoryButtons = Array.prototype.slice.call(
      levelsBar.querySelectorAll('.story-item')
    ).slice(0, 3);

    categoryButtons.forEach(function (button) {
      categoryBar.appendChild(button);
    });

    var separator = levelsBar.querySelector('.story-sep');
    if (separator) separator.remove();
  };

  // Conversation tables are rendered in Malagasy/phonetic/Hebrew order on desktop.
  // Mark them for the mobile-only Hebrew -> phonetic -> translation card order.
  var originalBuildSlides = App.buildSlides;
  App.buildSlides = function (lesson) {
    var slides = originalBuildSlides.call(this, lesson);
    if (Router.cat !== 'conversations') return slides;

    slides.forEach(function (slide) {
      if (!slide.html) return;
      slide.html = slide.html.replace(/🇲🇬\s*/g, '');
      slide.html = slide.html.replace(/<small\b[^>]*>\s*MG\s*<\/small>/gi, '');
      slide.html = slide.html.replace(/<span\b[^>]*>\s*MG\s*<\/span>/gi, '');

      var container = document.createElement('div');
      container.innerHTML = slide.html;
      container.querySelectorAll('.lesson-table').forEach(function (table) {
        var headers = Array.prototype.map.call(table.querySelectorAll('thead th'), function (th) {
          return th.textContent.trim().toLowerCase();
        });
        if (headers.indexOf('hebreo') !== -1 && headers.indexOf('fanononana') !== -1) {
          table.classList.add('conversation-phrases');
        }
      });
      slide.html = container.innerHTML;
    });
    return slides;
  };

  var lessonStyles = document.createElement('style');
  lessonStyles.textContent = [
    'body.mode-mobile .conversation-phrases tbody tr { display:flex !important; flex-direction:column; }',
    'body.mode-mobile .conversation-phrases tbody tr > td.he-cell { order:1; }',
    'body.mode-mobile .conversation-phrases tbody tr > td.pron-col { order:2; }',
    'body.mode-mobile .conversation-phrases tbody tr > td.col-mg { order:3; }',
    '#lessonView { -webkit-user-select:none; user-select:none; -webkit-touch-callout:none; }'
  ].join('\n');
  document.head.appendChild(lessonStyles);
})();
