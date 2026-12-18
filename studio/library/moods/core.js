// Moods: the face. (The mouth is replaced by lip-sync while the narrator speaks, unless lipsync:false.)
(function () {
  const FACES = {
    neutral: { eyes: 'open', brows: 'neutral', mouth: 'smile' },
    deadpan: { eyes: 'open', lid: 0.3, brows: 'neutral', mouth: 'flat' }, // a flat read: no smile, no tiredness, half-lidded
    happy: { eyes: 'happy', brows: 'up', mouth: 'grin' },
    smug: { eyes: 'open', brows: 'smug', squint: 0.5, mouth: 'smirk', tilt: -0.08 },
    excited: { eyes: 'wide', es: 1.12, brows: 'up', mouth: 'big', blush: 0.7 },
    angry: { eyes: 'open', brows: 'angry', mouth: 'shout' },
    annoyed: { eyes: 'open', brows: 'angry', squint: 0.35, mouth: 'flat' },
    sad: { eyes: 'open', brows: 'sad', mouth: 'frown' },
    crying: { eyes: 'closed', brows: 'sad', mouth: 'cry', tears: 1 },
    shocked: { eyes: 'wide', es: 1.2, brows: 'up', mouth: 'gasp', shock: 1 },
    panic: { eyes: 'wide', es: 1.1, brows: 'worried', mouth: 'wavy', sweat: 1 },
    nervous: { eyes: 'open', brows: 'worried', mouth: 'wavy', sweat: 1, dart: true },
    tired: { eyes: 'tired', lid: 0.55, bags: 1, brows: 'tired', mouth: 'flat' },
    dead: { eyes: 'open', lid: 0.45, pupil: 0.62, bags: 1.2, brows: 'tired', mouth: 'flat', look: [0, 0.15], lookFixed: true, noBlink: true },
    suspicious: { eyes: 'open', squint: 0.5, brows: 'angry', mouth: 'flat', look: [0.8, 0] },
    dreamy: { eyes: 'happy', brows: 'up', mouth: 'smile', blush: 0.8, look: [0.4, -0.6] },
    embarrassed: { eyes: 'open', brows: 'worried', mouth: 'wavy', blush: 1, look: [-0.8, 0.3] },
    proud: { eyes: 'open', lid: 0.4, brows: 'smug', mouth: 'smile', tilt: -0.1, hy: -6 },
    sleepy: { eyes: 'closed', brows: 'tired', mouth: 'flat', bags: 0.6 },
    chewing: { eyes: 'open', brows: 'neutral', mouth: 'chew', lipsync: false },
    yawning: { eyes: 'closed', brows: 'up', mouth: 'yawn', lipsync: false },
  };
  Lib.group('mood', Object.fromEntries(Object.keys(FACES).map((k) => [k, { describe: k }])), () => FACES);
})();
