// Frame formats: where the overlays sit in each aspect ratio (frame pixels) and how wide the sets must
// draw past their 1080-wide stage so a landscape camera never sees the edge of the world.
// Sets are designed on a 1080 x 1920 stage; the camera (studio/lib.js camFor) frames that stage for the
// format. 9:16 shows the stage as it always has (the numbers below are the original layout).
(function () {
  Lib.formats = {
    '9:16': {
      bleed: 260, // close shots near a set's edge (the kitchen) can look past the 1080 stage
      // fixed, separate bands (frame px): HUD 225-289 · clock ~360-480 (20 px clear of the pills) · title ~480-580 · picture · stamps
      // 530-1290 · captions ~1340-1460 · below 1500 the platform's own buttons and description
      hud: { y: 225 },
      caption: { y: 1400, size: 88 },
      title: { x: -50, y: 482, timeY: 388 }, // clear of the hair and of name pills below
      // read: a chat / story beside the hero, big enough to read on a phone; x 605-955 (clear of the platform's
      // right-hand icons past ~960) and y 575-1335 (clear of the captions from ~1340)
      phone: { from: 2600, side: { x: 250, y: 960, h: 660, rot: 0.06 }, read: { x: 240, y: 955, h: 760, rot: 0.035 }, center: { x: -20, y: 780, h: 980, rot: -0.04 } },
      stampY: [600, 1220], // stamp centres, in 1080 x 1920 units
      stampScale: 1,
    },
    '16:9': {
      bleed: 480,
      hud: { y: 72 },
      caption: { y: 900, size: 76 },
      title: { x: 0, y: 290, timeY: 210 },
      phone: { from: 1900, side: { x: 520, y: 560, h: 860, rot: 0.06 }, center: { x: 0, y: 560, h: 900, rot: -0.03 } },
      stampY: [600, 1220],
      stampScale: 0.85,
    },
  };
  // other aspect ratios borrow the closest layout
  Lib.formatFor = (w, h) => Lib.formats[w > h ? '16:9' : '9:16'];
})();
