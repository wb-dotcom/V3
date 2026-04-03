/**
 * promptBuilder.js — Builds AI prompts for post generation
 *
 * Incorporates:
 *  - Workspace brand voice, agent directives, image style
 *  - Active content library (topic-ranked, expanded on — not just referenced)
 *  - Recent post history to prevent repetition
 *  - Tone & focus topic as first-class generation drivers
 *  - Hard rules: no cut-off sentences, complete thoughts always
 */

const TONE_DESC = {
  professional:  'Authoritative and polished. Use formal language, data-driven insights, industry-specific vocabulary. No slang or filler phrases. Commands respect.',
  casual:        'Warm, conversational, and human. Write like a trusted colleague. Light humour welcome. Short punchy sentences mixed with flowing ones. Feels approachable.',
  witty:         'Clever, sharp, and unexpected. Use dry wit, subverted expectations, and punchy one-liners. Make the reader smirk. Avoid trying too hard — wit is subtle.',
  inspirational: 'Bold, motivational, emotionally resonant. Paint vivid pictures. Use strong active verbs. Build to a powerful conclusion or call to action. Move people.',
  educational:   'Clear, structured, informative. Teach one specific thing per post. Use concrete examples, analogies, and plain language. The reader must walk away knowing something new.',
};

const TONE_LENGTH_HINT = {
  professional:  'Posts should be substantive — 3 to 6 sentences. Long enough to deliver a real point, short enough to hold attention.',
  casual:        'Posts can be 2 to 5 sentences. Conversational rhythm. Short sentences land better here.',
  witty:         'Often shorter: 1 to 4 sentences. Punchlines need space. Do not over-explain.',
  inspirational: 'Build up: 3 to 7 sentences. Open with a hook, expand, land the message hard.',
  educational:   'Can be longer: 4 to 8 sentences. Structure matters — setup, explanation, example, takeaway.',
};

/**
 * Rank library items by relevance to the topic using keyword overlap.
 * Items without topic match are still included — just de-prioritised.
 */
function _rankLibrary(library, topic) {
  if (!library.length) return library;
  if (!topic.trim()) return library;

  const keywords = topic.toLowerCase()
    .split(/[\s,.-]+/)
    .filter(w => w.length > 3);

  if (!keywords.length) return library;

  return [...library].sort((a, b) => {
    const al = a.toLowerCase();
    const bl = b.toLowerCase();
    const aScore = keywords.filter(k => al.includes(k)).length;
    const bScore = keywords.filter(k => bl.includes(k)).length;
    return bScore - aScore;
  });
}

/**
 * Build a library block capped at maxChars, preserving full items where possible.
 */
function _buildLibraryBlock(library, topic, maxChars = 14000) {
  if (!library.length) return '';

  const ranked = _rankLibrary(library, topic);
  let result = '';
  let totalChars = 0;

  for (const item of ranked) {
    if (!item.trim()) continue;
    const separator = result ? '\n\n---\n\n' : '';
    if (totalChars + item.length <= maxChars) {
      result += separator + item.trim();
      totalChars += item.length;
    } else {
      const remaining = maxChars - totalChars;
      if (remaining > 300) {
        // Find a sentence boundary near the cut-off
        const partial = item.substring(0, remaining);
        const lastSentence = partial.lastIndexOf('. ');
        const cut = lastSentence > remaining * 0.6 ? lastSentence + 1 : remaining;
        result += separator + item.substring(0, cut).trim() + ' […]';
      }
      break;
    }
  }

  return result;
}

/**
 * Build the system + user prompt for a single post generation.
 *
 * @param {object}   ws          — workspace row (name, brand_voice, image_style, agent_directives)
 * @param {string[]} library     — array of active library item content strings
 * @param {object}   opts        — { topic, format, tone, index, total }
 * @param {object[]} recentPosts — recent DB posts for this workspace (content, topic fields)
 */
function build(ws, library, opts = {}, recentPosts = []) {
  const { topic = '', format = 'text', tone = 'professional', index = 1, total = 1 } = opts;

  // ── Brand voice ──────────────────────────────────────────────────────────────
  const brandVoice = (ws.brand_voice || '').trim()
    || 'Professional, clear, and authoritative. No hashtags. Sentence case.';

  // ── Tone ─────────────────────────────────────────────────────────────────────
  const toneDesc   = TONE_DESC[tone]       || TONE_DESC.professional;
  const toneLength = TONE_LENGTH_HINT[tone] || TONE_LENGTH_HINT.professional;

  // ── Agent directives (workspace rules — mandatory overrides) ─────────────────
  const directives = (ws.agent_directives || '').trim();
  const directivesBlock = directives ? `

╔══ CONTENT RULES & AGENT INSTRUCTIONS (MANDATORY — ALWAYS FOLLOW) ══╗
${directives}
╚══ END RULES ══╝` : '';

  // ── Image style ──────────────────────────────────────────────────────────────
  const imageStyle = (ws.image_style || '').trim();
  const imageStyleBlock = imageStyle ? `

IMAGE STYLE DIRECTIVE (apply to every IMAGE_PROMPT):
${imageStyle}
Every IMAGE_PROMPT you write must match this visual style precisely.` : '';

  // ── Content library ──────────────────────────────────────────────────────────
  const libContent = _buildLibraryBlock(library, topic);
  const libraryBlock = libContent ? `

╔══ CONTENT LIBRARY — YOUR PRIMARY SOURCE MATERIAL ══╗
You MUST draw real ideas, insights, stories, data points, or quotes from this library.
Ground every post in actual content from below. Expand on it. Never invent facts.
Pick ONE strong angle or insight per post and develop it fully.

${libContent}
╚══ END CONTENT LIBRARY ══╝` : '';

  // ── Recent posts — anti-repetition context ────────────────────────────────────
  let recentBlock = '';
  if (recentPosts.length > 0) {
    const previews = recentPosts
      .slice(0, 30)
      .map((p, i) => {
        // Show enough to understand topic + angle without burning tokens
        const preview = (p.content || '').substring(0, 180).replace(/\n+/g, ' ').trim();
        const topicTag = p.topic ? ` [topic: ${p.topic}]` : '';
        return `${i + 1}.${topicTag} "${preview}${preview.length === 180 ? '…' : ''}"`;
      })
      .join('\n');

    recentBlock = `

╔══ ALREADY PUBLISHED — DO NOT REPEAT THESE TOPICS, ANGLES, OR IDEAS ══╗
These posts have already been created for this workspace. Study them carefully.
You MUST choose a completely different topic, angle, or perspective for this post.
No recycled hooks, no similar openings, no overlapping insights.

${previews}
╚══ END ALREADY PUBLISHED ══╝`;
  }

  // ── Topic focus ───────────────────────────────────────────────────────────────
  const topicBlock = topic.trim()
    ? `\n\nFOCUS TOPIC: ${topic.trim()}\nThis post MUST be specifically about this topic. Find a fresh, precise angle within it that has NOT been covered in the already-published list above.`
    : '';

  // ── Format instructions ───────────────────────────────────────────────────────
  const formatInstructions = {
    text: `Generate a text-only post. No IMAGE_PROMPT.
Write in flowing natural paragraphs or punchy sentences — whatever best serves the tone.
No bullet lists unless the brand voice or agent instructions require them.`,

    image: `Generate a post with an image.
The written content and the image must complement each other — the image shows what the words say.
IMAGE_PROMPT must be detailed: describe subject, mood, lighting, composition, and style.
${imageStyle ? `Apply the image style directive above to the IMAGE_PROMPT.` : ''}`,

    graphic: `Generate a post with a designed graphic.
The OVERLAY_TEXT (3–7 words, bold headline) will be placed ON TOP of the graphic — make it punchy and standalone.
IMAGE_PROMPT describes the background/visual — not the text overlay.
${imageStyle ? `Apply the image style directive above to the IMAGE_PROMPT.` : ''}`,

    video: `Generate a post to accompany a short social video.
The copy should set context or intrigue before the viewer watches.
IMAGE_PROMPT is the video concept/scene description.`,
  }[format] || 'Generate a text-only post.';

  // ── Assemble system prompt ────────────────────────────────────────────────────
  const system = `You are the dedicated social media content writer for ${ws.name}.
Your job is to create original, compelling, complete social posts that sound exactly like the brand.

╔══ BRAND VOICE ══╗
${brandVoice}
╚══ END BRAND VOICE ══╝

╔══ TONE FOR THIS SESSION ══╗
${toneDesc}
Length guidance: ${toneLength}
╚══ END TONE ══╝
${directivesBlock}${imageStyleBlock}${libraryBlock}${recentBlock}

╔══ ABSOLUTE WRITING RULES — NEVER VIOLATE ══╗
1. COMPLETE EVERY SENTENCE AND THOUGHT. Never stop mid-sentence, mid-paragraph, or mid-idea. The post must be 100% finished.
2. DRAW FROM THE CONTENT LIBRARY. Every post must be grounded in real material from the library above. Do not invent or assume facts.
3. NEVER REPEAT. Do not reuse topics, angles, hooks, or insights from the "Already Published" list.
4. ONE CLEAR POINT. Each post develops ONE strong idea fully — no scattered multi-topic posts.
5. NO FILLER. Every sentence must earn its place. No padding, no clichés, no vague generalities.
6. MATCH THE BRAND VOICE EXACTLY. Re-read it before writing.
7. RESPECT AGENT INSTRUCTIONS. If agent directives set specific post length, format rules, or constraints — follow them precisely.
╚══ END RULES ══╝`;

  // ── Assemble user prompt ──────────────────────────────────────────────────────
  const user = `Write post ${index} of ${total}.${topicBlock}

Format: ${format.toUpperCase()}
${formatInstructions}

⚠️ CRITICAL: Write the COMPLETE post. Do not stop before the thought is fully finished. If the agent instructions specify a length — honour it exactly. No cut-offs.

Respond using ONLY this exact structure (nothing before POST:, nothing after the last field):
POST:
[the full, complete post content — every sentence finished]
${format !== 'text' ? `
IMAGE_PROMPT:
[detailed visual description for AI image generation — match the image style directive if provided]
` : ''}${format === 'graphic' ? `
OVERLAY_TEXT:
[3–7 word punchy headline for graphic overlay]
` : ''}`;

  return { system, user };
}

/**
 * Parse AI response into structured post data.
 */
function parse(rawText, format) {
  const text = (rawText || '').trim();

  // Extract POST content — everything between POST: and the next section marker
  const postMatch = text.match(/POST:\s*([\s\S]*?)(?:\n\s*IMAGE_PROMPT:|\n\s*OVERLAY_TEXT:|$)/i);
  let content = (postMatch?.[1] || text).trim();

  // Safety: strip any leaked section headers from content
  content = content.replace(/^\s*(IMAGE_PROMPT|OVERLAY_TEXT):\s*/im, '').trim();

  // Extract IMAGE_PROMPT
  const imgMatch = text.match(/IMAGE_PROMPT:\s*([\s\S]*?)(?:\n\s*OVERLAY_TEXT:|$)/i);
  const imagePrompt = imgMatch?.[1]?.trim() || null;

  // Extract OVERLAY_TEXT
  const overlayMatch = text.match(/OVERLAY_TEXT:\s*([\s\S]*?)$/i);
  const overlayText = overlayMatch?.[1]?.trim() || null;

  return { content, imagePrompt, overlayText };
}

module.exports = { build, parse };
