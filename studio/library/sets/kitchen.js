// Set "kitchen".
(function () {
  Lib.define('set', 'kitchen', {
    order: 6,
    describe: 'kitchen at night, hero stands next to the fridge (closed, its note readable). fridgeOpen: true = the door swings open (the note is then hidden; at night it throws a cold cone of light). The fridge is on his left: reach/point aim at it. companion: "cat" puts the cat on top of the fridge, watching him. Note text and whether the fridge is empty come from the episode\'s sceneState.kitchen (note: three short lines; a shot note only without sceneState).',
    target: 'left',
    companion: true,
    anchors: { face: [860, 1000] },
    cam: { zoom: { medium: 1.25 } }, // the hero is smaller here: matches the stand shots around it
    tags: ['hero'],
    wideSafe: true,
  }, (E) => {
    const { U, G, T, Wd, UI, S, EP, W, H, X0, XW, PI, INK, clamp, lerp, ease, kf, pop, spring, sstep, pt, guy, heroPose, withPal, palFor, HERO, MODE, skyOf, lightOf, HIP, sofaRoom, bedroomBase, burstBG, branchSky, BG, CAT, MOODS, PROPS, standBase, label, fitText, blink, talk, vis, talkEnv, KIT, companion } = E;
    const SST = EP.sceneState || {}; // a sceneState note wins over a shot's note (check refuses the two disagreeing)
    return (ctx, t, sh) => {
      const open = sh.fridgeOpen === true || sh.open === true ? clamp((t - sh.at - 0.2) / 0.3) : 0; // closed unless asked
      Wd.kitchen(ctx, t, open, { note: (SST.kitchen && SST.kitchen.note) || sh.note || KIT.note, fridge: KIT.fridge });
      if (MODE(sh) === 'night' || MODE(sh) === 'late') Wd.fridgeCone(ctx, open); // the cold cone only reads in a dark kitchen; under him, so it lights the floor, not his face
      const night = MODE(sh) !== 'day';
      if (!night) companion(ctx, t, sh, { x: 735, y: 488, s: 0.8, look: [0.55, 0.7] }); // on top of the fridge, looking down at him: clear of the captions and the HUD
      guy(ctx, (u) => heroPose(sh, { x: 840, y: 1420, s: 0.95, pose: 'stand' }, u), t);
      if (night) { Wd.light(ctx, 'fridge', { x: 560, y: 900, r: open > 0 ? 1300 : 700 }); } // daytime kitchens are lit by the day
      // at night the cat sits over the darkness with a cold rim from the fridge, or it reads as a black blob
      if (night) companion(ctx, t, sh, { x: 735, y: 488, s: 0.8, look: [0.55, 0.7], rim: '#BFE3FF' });
    };
  });
})();
