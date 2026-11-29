/* Put the three category story buttons in the header and leave levels in the footer. */
(function () {
  var renderStories = App.renderStories;

  App.renderStories = function () {
    renderStories.call(this);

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
  };
})();
