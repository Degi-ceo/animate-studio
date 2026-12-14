// Frame formats: where the overlays sit in each aspect ratio (frame pixels) and how wide the sets must
// draw past their 1080-wide stage so a landscape camera never sees the edge of the world.
// Sets are designed on a 1080 x 1920 stage; the camera (studio/lib.js camFor) frames that stage for the
// format. 9:16 shows the stage as it always has (the numbers below are the original layout).
(function () {
  Lib.formats = {
    '9:16': {
      bleed: 0,
      caption: { y: 1400, size: 88 },
      title: { x: -50, y: 520, timeY: 400 },
      phone: { from: 2600, side: { x: 190, y: 960, h: 900, rot: 0.07 }, center: { x: -40, y: 880, h: 1150, rot: -0.04 } },
      stampScale: 1,
    },
    '16:9': {
      bleed: 480,
      caption: { y: 900, size: 76 },
      title: { x: 0, y: 290, timeY: 190 },
      phone: { from: 1900, side: { x: 520, y: 560, h: 860, rot: 0.06 }, center: { x: 0, y: 560, h: 900, rot: -0.03 } },
      stampScale: 0.85,
    },
  };
  // other aspect ratios borrow the closest layout
  Lib.formatFor = (w, h) => Lib.formats[w > h ? '16:9' : '9:16'];
})();
