// Makes element.animate() follow its easing in the desktop app. Its webview (WebKitGTK) hands animations of things
// like transform and opacity to the graphics hardware, and there it ignores an easing given for the animation as a
// whole: they move at one speed, start to finish. (Nothing else shows it: getTiming() and getComputedStyle() say the
// easing's being followed. Only what's on the screen isn't.) It does follow a keyframe's own easing, and between
// two keyframes the two come to the same thing, so here it's moved to the first of them. CSS transitions and
// animations keep theirs on keyframes already. Harmless in other browsers, which follow either.
/* eslint-disable */
(function () {
  var animate = typeof Element !== 'undefined' && Element.prototype.animate;
  if (!animate) return;
  Element.prototype.animate = function (frames, timing) {
    if (Array.isArray(frames) && frames.length === 2 && timing && timing.easing && !frames[0].easing) {
      frames = [Object.assign({}, frames[0], { easing: timing.easing }), frames[1]];
      timing = Object.assign({}, timing, { easing: 'linear' });
    }
    return animate.call(this, frames, timing);
  };
})();
