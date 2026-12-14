// WRITE: idea -> episode.json (script + storyboard), by Claude. Also: `ideas` (brainstorm) and `review`
// (Claude looks at the finished contact sheet and writes notes).
const fs = require('fs');
const path = require('path');
const C = require('../catalog');
const E = require('../lib/episode');
const AI = require('../lib/claude');

function catalogue() {
  const L = [];
  L.push(`Sets that exist (one per scene below): ${Object.keys(C.SCENES).join(', ')}. Set the story where these sets work.`);
  L.push('\nscene (where, and what the shot shows):'); for (const [k, v] of Object.entries(C.SCENES)) L.push(`  ${k}: ${v}`);
  L.push(`\nmood (the hero's face): ${C.MOODS.join(', ')}`);
  L.push('\naction (the arms):'); for (const [k, v] of Object.entries(C.ACTIONS)) L.push(`  ${k}: ${v}`);
  L.push('\nmotion (the body over the shot):'); for (const [k, v] of Object.entries(C.MOTIONS)) L.push(`  ${k}: ${v}`);
  L.push(`\ncam: ${C.CAMS.join(', ')} (face = head and shoulders, close = just the face, medium = whole body, wide = the whole set)`);
  L.push(`camMove: ${C.CAM_MOVES.join(', ')} (default: a slow push)`);
  L.push(`in (transition into the shot): ${C.TRANSITIONS.join(', ')} (whip = fast pan for time jumps, flash = white flash for shocks, zoom = punch-in)`);
  L.push(`time (light and sky): ${C.TIMES.join(', ')}`);
  L.push(`fx: ${C.FX.join(', ')}`);
  L.push(`cat (on the sofa, or the cat scene): ${C.CAT.join(', ')}`);
  L.push(`screen.state (TV): ${C.TV_STATES.join(', ')} (show = the show playing, cliff = "to be continued", fire = drama on the show, countdown = next episode in 5, dialog = a question with two buttons, survive = happy ending, credits, season2 = big text + sub, off)`);
  L.push(`prop (the one thing in the hero's hand; only these exist): ${C.PROPS.join(', ')}`);
  L.push(`object (what the insert close-up drops in; only these exist): ${C.OBJECTS.join(', ')}`);
  L.push(`bg colours: ${C.BGS.join(', ')}`);
  L.push(`beat sfx: ${C.SFX.join(', ')} (many are automatic: whooshes on whips, pops on titles, thuds on hits, crunches when eating, clicks when mashing)`);
  L.push(`music moods: ${C.MUSIC.join(', ')}`);
  return L.join('\n');
}

function systemPrompt(root) {
  const tpl = fs.readFileSync(path.join(__dirname, '../prompts/write.md'), 'utf8');
  const example = fs.readFileSync(path.join(root, 'examples/just-one-episode/episode.json'), 'utf8');
  return tpl.replace('{{CATALOGUE}}', catalogue()).replace('{{EXAMPLE}}', example);
}

async function run(ctx) {
  const ideaFile = ctx.file('idea.json');
  if (!fs.existsSync(ideaFile)) throw new Error(`no idea.json in ${ctx.dir}`);
  const idea = JSON.parse(fs.readFileSync(ideaFile, 'utf8'));
  if (fs.existsSync(ctx.file('episode.json')) && !ctx.opts.rewrite) { ctx.log('episode.json exists: keeping it (pass --rewrite to write a new one)'); return; }
  const system = systemPrompt(ctx.root);
  let request = `Write the episode for this idea:\n${JSON.stringify(idea, null, 2)}${ctx.opts.notes ? `\n\nNotes from the producer: ${ctx.opts.notes}` : ''}`;
  for (let attempt = 1; attempt <= 3; attempt++) {
    ctx.log(`Claude is writing the script and storyboard (attempt ${attempt})…`);
    const text = await AI.ask({ system, content: request });
    let ep, errs;
    try { ep = AI.parseJSON(text); errs = E.validate(ep); } catch (e) { errs = [`the reply is not valid JSON: ${e.message}`]; }
    if (!errs.length) {
      ep.slug = ctx.slug;
      if (idea.format && !ep.format) ep.format = idea.format; // the frame chosen with the idea (9:16 or 16:9)
      fs.writeFileSync(ctx.file('episode.json'), JSON.stringify(ep, null, 2));
      if (ep.post) fs.writeFileSync(ctx.file('post.txt'), `${ep.post.caption || ''}\n\n${(ep.post.hashtags || []).join(' ')}\n`);
      const words = E.narration(ep, { tags: false }).split(' ').length;
      ctx.log(`"${ep.title}": ${ep.beats.length} beats, ${words} words (~${Math.round(words / 2.9)} s)`);
      return ep;
    }
    ctx.warn(`${errs.length} problem(s): ${errs.slice(0, 5).join(' | ')}`);
    request = `Write the episode for this idea:\n${JSON.stringify(idea, null, 2)}\n\nYour previous answer had these problems. Fix all of them and reply with the complete corrected JSON only:\n- ${errs.join('\n- ')}\n\nPrevious answer:\n${text.slice(0, 60000)}`;
  }
  throw new Error('could not get a valid episode.json from Claude after 3 attempts');
}

async function ideas({ root, n = 10, theme }) {
  const used = fs.existsSync(path.join(root, 'ideas.json')) ? JSON.parse(fs.readFileSync(path.join(root, 'ideas.json'), 'utf8')) : [];
  const system = 'You develop episode ideas for a TikTok channel of first-person animated storytime cartoons (45-70 s): one young guy narrates a relatable everyday disaster, deadpan, escalating, with a loop ending. His cat reacts. Sets available: living room with TV, kitchen, bedroom, a desk with a laptop, outside. No brands, no real people.';
  const content = `Give ${n} NEW episode ideas${theme ? ` around the theme "${theme}"` : ''}. Avoid these existing ones: ${used.map((x) => x.title).join('; ') || 'none'}.
Reply with a JSON array only: [{ "title": "...", "premise": "one sentence", "hook": "the first spoken line", "escalation": ["step 1", "step 2", "step 3"], "ending": "the twist + loop back" }]`;
  const text = await AI.ask({ system, content, maxTokens: 16000, effort: 'medium' });
  const list = AI.parseJSON(text);
  fs.writeFileSync(path.join(root, 'ideas.json'), JSON.stringify(used.concat(list), null, 2));
  list.forEach((x, i) => console.log(`${String(i + 1).padStart(2)}. ${x.title}: ${x.premise}`));
  console.log(`\n→ ideas.json (${used.length + list.length} ideas). Make the next ones with: node pipeline/cli.js make --from-ideas --count 1`);
  return list;
}

// Claude watches the contact sheet and writes a short director's review
async function review(ctx) {
  const sheet = fs.readFileSync(ctx.file('sheet.png'));
  const ep = JSON.parse(fs.readFileSync(ctx.file('episode.json'), 'utf8'));
  const text = await AI.ask({
    system: 'You are an animation director reviewing a contact sheet of frames from a 9:16 cartoon. Be concrete and brief.',
    content: [AI.image(sheet), { type: 'text', text: `Episode "${ep.title}". Frames are in time order, left to right, top to bottom. List up to 8 problems that a viewer would notice (faces hidden by captions or props, unreadable text, shots that do not match the line, repetitive framing, a weak hook), each with the beat it belongs to and the episode.json change that fixes it. Then rate the episode 1-10.` }],
    maxTokens: 8000, effort: 'medium',
  });
  fs.writeFileSync(ctx.file('review.md'), text);
  ctx.log('review → review.md');
}

module.exports = { run, ideas, review, catalogue, systemPrompt };
