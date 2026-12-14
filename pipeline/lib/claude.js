// Claude via the official Anthropic SDK. Credentials: ANTHROPIC_API_KEY (or an `ant auth login` profile).
const Anthropic = require('@anthropic-ai/sdk').default;

const MODEL = process.env.CLAUDE_MODEL || 'claude-opus-5-5';
let client = null;
const api = () => (client ||= new Anthropic());

// one request -> the text of the answer. Streams (long outputs), adaptive thinking, and the server-side
// refusal fallback, so a policy false-positive is retried on another model instead of failing the run.
async function ask({ system, content, maxTokens = 64000, effort = 'high' }) {
  const stream = api().beta.messages.stream({
    model: MODEL,
    max_tokens: maxTokens,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    thinking: { type: 'adaptive' },
    output_config: { effort },
    system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
    messages: [{ role: 'user', content }],
  });
  const msg = await stream.finalMessage();
  if (msg.stop_reason === 'refusal') throw new Error(`Claude declined (${msg.stop_details && msg.stop_details.category}): ${msg.stop_details && msg.stop_details.explanation}`);
  if (msg.stop_reason === 'max_tokens') throw new Error('Claude hit max_tokens before finishing');
  return msg.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
}

// the first JSON object or array in a reply (models sometimes wrap it in ```json fences)
function parseJSON(text) {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(text);
  const s = fenced ? fenced[1] : text;
  const a = s.search(/[[{]/);
  if (a < 0) throw new Error('no JSON in the reply');
  const open = s[a], close = open === '{' ? '}' : ']';
  const b = s.lastIndexOf(close);
  return JSON.parse(s.slice(a, b + 1));
}

const image = (buf, mediaType = 'image/png') => ({ type: 'image', source: { type: 'base64', media_type: mediaType, data: buf.toString('base64') } });

module.exports = { ask, parseJSON, image, MODEL };
