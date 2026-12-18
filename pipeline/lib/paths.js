// Where episodes live: <repo>/episodes, or ANIMATE_EPISODES (an absolute folder). test:ui points it at a temp
// copy, so an end-to-end run can never leave a post.txt, post.json or publish-state.json behind in the repo.
const path = require('path');
const episodes = (root) => process.env.ANIMATE_EPISODES || path.join(root, 'episodes');
module.exports = { episodes };
