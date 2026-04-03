/**
 * platforms/buffer.js — Buffer GraphQL API integration (v3)
 * Endpoint: https://api.buffer.com  (single GraphQL endpoint)
 * Auth:     Authorization: Bearer TOKEN
 */

const fetch = require('node-fetch');
const fs    = require('fs');
const path  = require('path');

const GQL_ENDPOINT = 'https://api.buffer.com';

// ── GraphQL helper ────────────────────────────────────────────────────────────

async function gql(token, query, variables = {}) {
  const res = await fetch(GQL_ENDPOINT, {
    method:  'POST',
    headers: {
      'Content-Type':  'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify({ query, variables }),
    timeout: 20000
  });

  const text = await res.text();
  if (!res.ok) throw new Error(`Buffer API ${res.status}: ${text.slice(0, 800)}`);

  let json;
  try { json = JSON.parse(text); }
  catch { throw new Error(`Buffer returned non-JSON: ${text.slice(0, 400)}`); }

  if (json.errors && json.errors.length > 0) {
    const msg = json.errors.map(e => e.message).join('; ');
    console.error('[Buffer] GraphQL errors FULL:', JSON.stringify(json.errors, null, 2));
    throw new Error(msg);
  }

  return json.data;
}

// Introspect schema once per session for debugging
let _schemaIntrospected = false;
async function _introspectSchema(token) {
  if (_schemaIntrospected) return;
  _schemaIntrospected = true;
  try {
    // Input type fields
    const inp = await gql(token, `query { __type(name:"CreatePostInput") { inputFields { name type { name kind ofType { name } } } } }`);
    console.log('[Buffer] CreatePostInput inputFields:', JSON.stringify(inp?.__type?.inputFields, null, 2));
    // Mutation return type
    const mut = await gql(token, `query { __type(name:"Mutation") { fields { name type { name kind possibleTypes { name } ofType { name possibleTypes { name } } } } } }`);
    const createPostField = mut?.__type?.fields?.find(f => f.name === 'createPost');
    console.log('[Buffer] createPost return type:', JSON.stringify(createPostField, null, 2));
  } catch (e) {
    console.warn('[Buffer] Schema introspection failed:', e.message);
  }
}

// ── Test connection ───────────────────────────────────────────────────────────

async function testConnection(token) {
  const data = await gql(token.trim(), `
    query TestConnection {
      account {
        organizations {
          id
          name
        }
      }
    }
  `);

  const orgs = data?.account?.organizations || [];
  if (orgs.length === 0) throw new Error('No organizations found in this Buffer account');

  return { ok: true, orgId: orgs[0].id, orgName: orgs[0].name || orgs[0].id };
}

// ── Get channels ──────────────────────────────────────────────────────────────

async function getChannels(token) {
  const t = token.trim();

  // Step 1: get org IDs
  const accountData = await gql(t, `
    query GetOrgs {
      account {
        organizations {
          id
          name
        }
      }
    }
  `);

  const orgs = accountData?.account?.organizations || [];
  if (orgs.length === 0) throw new Error('No Buffer organizations found — check your account');

  // Step 2: get channels for each org
  const allChannels = [];
  for (const org of orgs) {
    const channelData = await gql(t, `
      query GetChannels {
        channels(input: { organizationId: "${org.id}" }) {
          id
          name
          displayName
          service
          avatar
          isQueuePaused
        }
      }
    `);

    const channels = channelData?.channels || [];
    channels.forEach(ch => allChannels.push({
      id:          ch.id,
      service:     (ch.service || 'buffer').toLowerCase(),
      name:        ch.displayName || ch.name || ch.id,
      avatar:      ch.avatar || null,
      orgId:       org.id,
    }));
  }

  return allChannels;
}

// ── Image upload ──────────────────────────────────────────────────────────────

async function _uploadCatbox(fileBuffer, filename) {
  try {
    const FormData = require('form-data');
    const form = new FormData();
    form.append('reqtype', 'fileupload');
    form.append('fileToUpload', fileBuffer, { filename, knownLength: fileBuffer.length });
    const res = await fetch('https://catbox.moe/user/api.php', {
      method: 'POST', body: form, headers: form.getHeaders(), timeout: 30000
    });
    const text = (await res.text()).trim();
    if (!res.ok || !text.startsWith('https://files.catbox.moe/')) return null;
    return text;
  } catch { return null; }
}

async function _upload0x0(fileBuffer, filename) {
  try {
    const FormData = require('form-data');
    const form = new FormData();
    form.append('file', fileBuffer, { filename });
    const res = await fetch('https://0x0.st', {
      method: 'POST', body: form, headers: form.getHeaders(), timeout: 30000
    });
    if (!res.ok) return null;
    const url = (await res.text()).trim();
    return url.startsWith('https://0x0.st/') ? url : null;
  } catch { return null; }
}

async function _uploadLitterbox(fileBuffer, filename) {
  try {
    const FormData = require('form-data');
    const form = new FormData();
    form.append('reqtype', 'fileupload');
    form.append('time', '72h');
    form.append('fileToUpload', fileBuffer, { filename });
    const res = await fetch('https://litterbox.catbox.moe/resources/internals/api.php', {
      method: 'POST', body: form, headers: form.getHeaders(), timeout: 30000
    });
    if (!res.ok) return null;
    const url = (await res.text()).trim();
    return url.startsWith('https://litter.catbox.moe/') ? url : null;
  } catch { return null; }
}

async function _uploadTransferSh(fileBuffer, filename) {
  try {
    const res = await fetch(`https://transfer.sh/${encodeURIComponent(filename)}`, {
      method: 'PUT', body: fileBuffer,
      headers: { 'Max-Days': '30', 'Content-Type': 'application/octet-stream' },
      timeout: 25000
    });
    if (!res.ok) return null;
    const url = (await res.text()).trim();
    return url.startsWith('http') ? url : null;
  } catch { return null; }
}

async function uploadImagePublic(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return null;
  let fileBuffer;
  try { fileBuffer = fs.readFileSync(filePath); }
  catch { return null; }

  const filename = path.basename(filePath);
  console.log(`[Buffer/upload] Uploading: ${filename} (${Math.round(fileBuffer.length / 1024)}KB)`);

  const url = await _uploadCatbox(fileBuffer, filename)
           || await _upload0x0(fileBuffer, filename)
           || await _uploadLitterbox(fileBuffer, filename)
           || await _uploadTransferSh(fileBuffer, filename);

  if (url) console.log(`[Buffer/upload] ✓ Hosted at: ${url}`);
  else     console.warn(`[Buffer/upload] ✗ All upload providers failed`);
  return url || null;
}

// ── Platform rules ────────────────────────────────────────────────────────────

const PLATFORM_RULES = {
  linkedin:  { text: true,  image: true,  graphic: true,  requiresMedia: false },
  twitter:   { text: true,  image: true,  graphic: true,  requiresMedia: false },
  instagram: { text: false, image: true,  graphic: true,  requiresMedia: true  },
  facebook:  { text: true,  image: true,  graphic: true,  requiresMedia: false },
  pinterest: { text: false, image: true,  graphic: true,  requiresMedia: true  },
  threads:   { text: true,  image: true,  graphic: true,  requiresMedia: false },
};

// ── Push post ─────────────────────────────────────────────────────────────────

/**
 * Push a post to one or more Buffer channels via GraphQL.
 *
 * @param {string}   token        Buffer Bearer token
 * @param {Array}    channelPairs [{channelId, text, service}] — one per channel
 * @param {string}   imagePath    Local file path (optional)
 * @param {string}   imageUrl     Pre-uploaded public URL (optional, skips upload)
 * @param {string}   scheduledAt  ISO string or null
 * @returns {{ postIds, imageUrl }}
 */
async function pushPost(token, channelPairs, imagePath, imageUrl, scheduledAt, videoPath, videoUrl, explicitMode) {
  if (!channelPairs || channelPairs.length === 0) throw new Error('No channels selected');
  const t = token.trim();

  // Log schema once per session so we know the real field names
  _introspectSchema(t).catch(() => {});

  // Resolve video URL first (takes priority over image)
  let finalVideoUrl = videoUrl || null;
  if (!finalVideoUrl && videoPath) {
    finalVideoUrl = await uploadImagePublic(videoPath); // same upload logic works for video
    if (!finalVideoUrl) console.warn('[Buffer] Video upload failed — falling back to image');
  }

  // Resolve image URL
  let finalImageUrl = imageUrl || null;
  if (!finalVideoUrl && !finalImageUrl && imagePath) {
    finalImageUrl = await uploadImagePublic(imagePath);
    if (!finalImageUrl) console.warn('[Buffer] Image upload failed — posting text only');
  }

  const hasMedia = !!(finalImageUrl || finalVideoUrl);

  // Filter channels by platform support
  const skippedServices = [];
  const eligible = channelPairs.filter(({ service }) => {
    const svc = (service || 'unknown').toLowerCase();
    const rules = PLATFORM_RULES[svc];
    if (!rules) return true; // unknown platform — allow
    if (rules.requiresMedia && !hasMedia) {
      console.warn(`[Buffer] Skipping ${svc}: requires an image but none could be uploaded`);
      skippedServices.push(svc);
      return false;
    }
    return true;
  });

  if (eligible.length === 0) {
    throw new Error(
      `No eligible channels — Instagram/Pinterest require an image but the image upload failed. ` +
      `Check your internet connection or generate a post with an image first.`
    );
  }

  // Determine scheduling
  const nowISO = new Date().toISOString();
  let mode    = 'shareNow';
  let dueAt   = null;

  if (scheduledAt) {
    const d = new Date(scheduledAt);
    if (!isNaN(d.getTime()) && d.toISOString() > nowISO) {
      dueAt = d.toISOString();
      mode  = 'customScheduled';
    }
  }

  const postIds = [];
  const errors  = [];

  for (const { channelId, text, service } of eligible) {
    try {
      const escapedText = text.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
      // Mode resolution: explicit wins, then infer from dueAt, default shareNow
      const modeVal   = explicitMode || (dueAt ? 'customScheduled' : 'shareNow');
      const dueAtLine = (modeVal === 'customScheduled' && dueAt) ? `dueAt: "${dueAt}",` : '';
      const svc         = (service || '').toLowerCase();

      // Assets: video takes priority over image
      let assetsLine = '';
      if (finalVideoUrl) {
        assetsLine = `assets: { videos: [{ url: "${finalVideoUrl.replace(/"/g, '\\"')}" }] },`;
      } else if (finalImageUrl) {
        assetsLine = `assets: { images: [{ url: "${finalImageUrl.replace(/"/g, '\\"')}" }] },`;
      }

      // Instagram requires metadata with type and shouldShareToFeed
      const metaLine = svc === 'instagram'
        ? `metadata: { instagram: { type: post, shouldShareToFeed: true } },`
        : '';

      const mutation = `
        mutation CreatePost {
          createPost(input: {
            channelId: "${channelId}",
            text: "${escapedText}",
            schedulingType: automatic,
            mode: ${modeVal},
            ${dueAtLine}
            ${assetsLine}
            ${metaLine}
          }) {
            __typename
            ... on PostActionSuccess {
              post { id }
            }
            ... on MutationError {
              message
            }
          }
        }
      `;

      const data   = await gql(t, mutation);
      const result = data?.createPost;

      console.log(`[Buffer] createPost result for ${service}:`, JSON.stringify(result));

      if (!result) throw new Error('Empty response from Buffer API');

      // Any error type implements the MutationError interface (has .message)
      if (result.__typename !== 'PostActionSuccess') {
        throw new Error(result.message || `Buffer error: ${result.__typename || 'unknown'}`);
      }

      const postId = result.post?.id;
      if (!postId) throw new Error('No post ID returned from Buffer');
      console.log(`[Buffer] ✓ ${service}: post ${postId}`);
      postIds.push(postId);

    } catch (err) {
      errors.push(`${service || channelId}: ${err.message}`);
      console.warn(`[Buffer] ✗ ${service} (${channelId}): ${err.message}`);
    }
  }

  if (postIds.length === 0) {
    const skipped = channelPairs.length - eligible.length;
    const skipNote = skipped > 0 ? ` (${skipped} channel(s) skipped — Instagram/Pinterest require an image)` : '';
    throw new Error(`All channels failed: ${errors.join('; ')}${skipNote}`);
  }

  if (errors.length > 0) {
    console.warn('[Buffer] Some channels failed:', errors.join('; '));
  }

  return { postIds, imageUrl: finalImageUrl, skipped: skippedServices };
}

module.exports = { testConnection, getChannels, pushPost, uploadImagePublic };
