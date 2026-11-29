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
})();
