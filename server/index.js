const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const express = require('express');
const { MongoClient, ObjectId } = require('mongodb');
const bcrypt = require('bcryptjs');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));

const URI = process.env.REACT_APP_MONGODB_URI || process.env.MONGODB_URI || process.env.REACT_APP_MONGO_URI || '';
const DB = 'chatapp';

let db;
let inMemory = null; // when set, use in-memory store instead of MongoDB

async function connect() {
  if (URI && typeof URI === 'string' && URI.startsWith('mongodb')) {
    const client = await MongoClient.connect(URI);
    db = client.db(DB);
    console.log('MongoDB connected');
    return;
  }
  console.warn('MongoDB URI not set — using in-memory store (data is lost on restart). Add REACT_APP_MONGODB_URI to .env for persistence.');
  inMemory = { users: [], sessions: [] };
  db = null;
}

function getCollection(name) {
  if (db) {
    return db.collection(name);
  }
  const list = inMemory[name] || [];
  const id = () => String(Date.now() + Math.random().toString(36).slice(2, 9));
  return {
    async findOne(q) {
      const key = q._id !== undefined ? '_id' : Object.keys(q)[0];
      const val = q._id !== undefined ? (q._id.toString?.() || q._id) : q[key];
      return list.find((doc) => (key === '_id' ? String(doc._id) === String(val) : doc[key] === val)) || null;
    },
    async insertOne(doc) {
      const _id = id();
      list.push({ ...doc, _id });
      return { insertedId: _id };
    },
    async updateOne(filter, update) {
      const key = filter._id ? '_id' : Object.keys(filter)[0];
      const val = filter._id ? (filter._id.toString?.() || filter._id) : filter[key];
      const idx = list.findIndex((d) => (key === '_id' ? String(d._id) === val : d[key] === val));
      if (idx === -1) return { modifiedCount: 0 };
      if (update.$set) list[idx] = { ...list[idx], ...update.$set };
      if (update.$push) {
        const k = Object.keys(update.$push)[0];
        list[idx][k] = list[idx][k] || [];
        list[idx][k].push(...(Array.isArray(update.$push[k]) ? update.$push[k] : [update.$push[k]]));
      }
      return { modifiedCount: 1 };
    },
    async deleteOne(filter) {
      const key = filter._id ? '_id' : Object.keys(filter)[0];
      const val = filter._id ? (filter._id.toString?.() || filter._id) : filter[key];
      const idx = list.findIndex((d) => (key === '_id' ? String(d._id) === val : d[key] === val));
      if (idx === -1) return { deletedCount: 0 };
      list.splice(idx, 1);
      return { deletedCount: 1 };
    },
    find(q) {
      const matches = !q || Object.keys(q).length === 0 ? [...list] : list.filter((d) => Object.entries(q).every(([k, v]) => d[k] === v));
      return {
        sort(sortOpts) {
          const key = Object.keys(sortOpts)[0];
          const desc = sortOpts[key] === -1;
          matches.sort((a, b) => {
            const av = a[key];
            const bv = b[key];
            if (av == null && bv == null) return 0;
            if (av == null) return desc ? -1 : 1;
            if (bv == null) return desc ? 1 : -1;
            const c = av < bv ? -1 : av > bv ? 1 : 0;
            return desc ? -c : c;
          });
          return { toArray: () => Promise.resolve(matches) };
        },
      };
    },
    async countDocuments() {
      return list.length;
    },
  };
}

function toSessionId(id) {
  return db ? new ObjectId(id) : id;
}

app.get('/', (req, res) => {
  res.send(`
    <html>
      <body style="font-family:sans-serif;padding:2rem;background:#00356b;color:white;min-height:100vh;display:flex;align-items:center;justify-content:center;margin:0">
        <div style="text-align:center">
          <h1>Chat API Server</h1>
          <p>Backend is running. Use the React app at <a href="http://localhost:3000" style="color:#ffd700">localhost:3000</a></p>
          <p><a href="/api/status" style="color:#ffd700">Check DB status</a></p>
        </div>
      </body>
    </html>
  `);
});

app.get('/api/status', async (req, res) => {
  try {
    const usersCount = await getCollection('users').countDocuments();
    const sessionsCount = await getCollection('sessions').countDocuments();
    const hasYouTubeKey = !!(process.env.YOUTUBE_API_KEY || process.env.REACT_APP_YOUTUBE_API_KEY);
    res.json({ usersCount, sessionsCount, youtubeConfigured: hasYouTubeKey });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Users ────────────────────────────────────────────────────────────────────

app.post('/api/users', async (req, res) => {
  try {
    const { username, password, email, firstName, lastName } = req.body;
    if (!username || !password)
      return res.status(400).json({ error: 'Username and password required' });
    const name = String(username).trim().toLowerCase();
    const users = getCollection('users');
    const existing = await users.findOne({ username: name });
    if (existing) return res.status(400).json({ error: 'Username already exists' });
    const hashed = await bcrypt.hash(password, 10);
    await users.insertOne({
      username: name,
      password: hashed,
      email: email ? String(email).trim().toLowerCase() : null,
      firstName: firstName ? String(firstName).trim() : '',
      lastName: lastName ? String(lastName).trim() : '',
      createdAt: new Date().toISOString(),
    });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/users/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password)
      return res.status(400).json({ error: 'Username and password required' });
    const name = username.trim().toLowerCase();
    const user = await getCollection('users').findOne({ username: name });
    if (!user) return res.status(401).json({ error: 'User not found' });
    const ok = await bcrypt.compare(password, user.password);
    if (!ok) return res.status(401).json({ error: 'Invalid password' });
    res.json({
      ok: true,
      username: name,
      firstName: user.firstName || '',
      lastName: user.lastName || '',
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Sessions ─────────────────────────────────────────────────────────────────

app.get('/api/sessions', async (req, res) => {
  try {
    const { username } = req.query;
    if (!username) return res.status(400).json({ error: 'username required' });
    const sessions = await getCollection('sessions')
      .find({ username })
      .sort({ createdAt: -1 })
      .toArray();
    res.json(
      sessions.map((s) => ({
        id: String(s._id),
        agent: s.agent || null,
        title: s.title || null,
        createdAt: s.createdAt,
        messageCount: (s.messages || []).length,
      }))
    );
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/sessions', async (req, res) => {
  try {
    const { username, agent } = req.body;
    if (!username) return res.status(400).json({ error: 'username required' });
    const { title } = req.body;
    const result = await getCollection('sessions').insertOne({
      username,
      agent: agent || null,
      title: title || null,
      createdAt: new Date().toISOString(),
      messages: [],
    });
    res.json({ id: String(result.insertedId) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/sessions/:id', async (req, res) => {
  try {
    await getCollection('sessions').deleteOne({ _id: toSessionId(req.params.id) });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/sessions/:id/title', async (req, res) => {
  try {
    const { title } = req.body;
    await getCollection('sessions').updateOne(
      { _id: toSessionId(req.params.id) },
      { $set: { title } }
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── YouTube channel data ─────────────────────────────────────────────────────
// Fetches video metadata for a channel using YouTube Data API v3.
// Requires YOUTUBE_API_KEY in env. Returns JSON array: title, description,
// duration, release date, viewCount, likeCount, commentCount, videoUrl.
// Transcript is not provided by the Data API (left null).

function parseChannelFromUrl(url) {
  if (!url || typeof url !== 'string') return null;
  const u = url.trim();
  const channelIdMatch = u.match(/youtube\.com\/channel\/([a-zA-Z0-9_-]+)/);
  if (channelIdMatch) return { type: 'id', value: channelIdMatch[1] };
  const handleMatch = u.match(/youtube\.com\/@([a-zA-Z0-9_.-]+)/);
  if (handleMatch) return { type: 'handle', value: handleMatch[1] };
  const handleShort = u.match(/@([a-zA-Z0-9_.-]+)/);
  if (handleShort) return { type: 'handle', value: handleShort[1] };
  return null;
}

async function getUploadsPlaylistId(channelRef, apiKey) {
  const q = new URLSearchParams();
  q.set('key', apiKey);
  q.set('part', 'contentDetails');
  if (channelRef.type === 'id') {
    q.set('id', channelRef.value);
  } else {
    // @handle URLs must use forHandle; forUsername only works for legacy user/ URLs
    const handle = channelRef.value.startsWith('@') ? channelRef.value : `@${channelRef.value}`;
    q.set('forHandle', handle);
  }
  const res = await fetch(`https://www.googleapis.com/youtube/v3/channels?${q.toString()}`);
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`YouTube API channels: ${res.status} ${err}`);
  }
  const data = await res.json();
  const channel = data.items?.[0];
  if (!channel?.contentDetails?.relatedPlaylists?.uploads) {
    throw new Error('Channel not found or has no uploads playlist');
  }
  return channel.contentDetails.relatedPlaylists.uploads;
}

async function getPlaylistVideoIds(playlistId, maxVideos, apiKey) {
  const want = Math.max(1, Math.min(50, Number(maxVideos) || 10));
  const videoIds = [];
  let pageToken = '';
  while (videoIds.length < want) {
    const requestSize = Math.min(50, want - videoIds.length);
    const q = new URLSearchParams();
    q.set('key', apiKey);
    q.set('part', 'contentDetails');
    q.set('playlistId', playlistId);
    q.set('maxResults', String(requestSize));
    if (pageToken) q.set('pageToken', pageToken);
    const url = `https://www.googleapis.com/youtube/v3/playlistItems?${q.toString()}`;
    const res = await fetch(url);
    if (!res.ok) {
      const err = await res.text();
      throw new Error(`YouTube API playlistItems: ${res.status} ${err}`);
    }
    const data = await res.json();
    const items = data.items || [];
    console.log('[YouTube] playlistItems response: requested', requestSize, 'got', items.length, 'pageToken=', !!pageToken);
    for (const item of items) {
      const id = item.contentDetails?.videoId;
      if (id) videoIds.push(id);
    }
    pageToken = data.nextPageToken || '';
    if (!pageToken || items.length === 0) break;
  }
  console.log('[YouTube] getPlaylistVideoIds total ids:', videoIds.length);
  return videoIds.slice(0, want);
}

function parseDuration(iso) {
  if (!iso) return null;
  const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return iso;
  const h = parseInt(match[1] || 0, 10);
  const m = parseInt(match[2] || 0, 10);
  const s = parseInt(match[3] || 0, 10);
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function durationToSeconds(iso) {
  if (!iso) return null;
  const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return null;
  const h = parseInt(match[1] || 0, 10);
  const m = parseInt(match[2] || 0, 10);
  const s = parseInt(match[3] || 0, 10);
  return h * 3600 + m * 60 + s;
}

async function getVideoDetails(videoIds, apiKey) {
  if (videoIds.length === 0) return [];
  const chunks = [];
  for (let i = 0; i < videoIds.length; i += 50) {
    chunks.push(videoIds.slice(i, i + 50));
  }
  const all = [];
  for (const ids of chunks) {
    const params = new URLSearchParams({
      key: apiKey,
      part: 'snippet,contentDetails,statistics',
      id: ids.join(','),
    });
    const res = await fetch(`https://www.googleapis.com/youtube/v3/videos?${params}`);
    if (!res.ok) {
      const err = await res.text();
      throw new Error(`YouTube API videos: ${res.status} ${err}`);
    }
    const data = await res.json();
    const items = data.items || [];
    for (const v of items) {
      const s = v.snippet || {};
      const c = v.contentDetails || {};
      const t = v.statistics || {};
      all.push({
        videoId: v.id,
        title: s.title || '',
        description: (s.description || '').slice(0, 5000),
        transcript: null,
        duration: parseDuration(c.duration),
        durationSeconds: durationToSeconds(c.duration),
        releaseDate: s.publishedAt || null,
        viewCount: parseInt(t.viewCount, 10) || 0,
        likeCount: parseInt(t.likeCount, 10) || 0,
        commentCount: parseInt(t.commentCount, 10) || 0,
        videoUrl: `https://www.youtube.com/watch?v=${v.id}`,
        thumbnailUrl: s.thumbnails?.high?.url || s.thumbnails?.medium?.url || s.thumbnails?.default?.url || null,
      });
    }
  }
  return all;
}

app.get('/api/youtube/channel', async (req, res) => {
  try {
    const apiKey = (process.env.YOUTUBE_API_KEY || process.env.REACT_APP_YOUTUBE_API_KEY || '').trim();
    console.log('[YouTube] request received, key present:', !!apiKey);
    if (!apiKey) {
      return res.status(500).json({ error: 'YOUTUBE_API_KEY not configured' });
    }
    const url = req.query.url;
    const rawMax = req.query.max;
    const max = Math.min(100, Math.max(1, parseInt(String(rawMax), 10) || 10));
    console.log('[YouTube] query max=', rawMax, 'parsed max=', max);
    const channelRef = parseChannelFromUrl(url);
    if (!channelRef) {
      return res.status(400).json({ error: 'Invalid channel URL. Use e.g. https://www.youtube.com/@veritasium' });
    }
    const playlistId = await getUploadsPlaylistId(channelRef, apiKey);
    const videoIds = await getPlaylistVideoIds(playlistId, max, apiKey);
    console.log('[YouTube] requested max=', max, 'videoIds fetched=', videoIds.length);
    const videos = await getVideoDetails(videoIds, apiKey);
    console.log('[YouTube] videos returned=', videos.length);

    const isVeritasium = (channelRef.type === 'handle' && channelRef.value.toLowerCase() === 'veritasium') ||
      (channelRef.type === 'id' && channelRef.value.toLowerCase().includes('veritasium'));
    if (isVeritasium && videos.length >= 10) {
      const path = require('path');
      const fs = require('fs');
      const publicDir = path.join(__dirname, '..', 'public');
      const samplePath = path.join(publicDir, 'veritasium_sample.json');
      try {
        fs.writeFileSync(samplePath, JSON.stringify({ channel: url, maxVideos: 10, videos }, null, 2), 'utf8');
      } catch (e) {
        console.warn('Could not write veritasium_sample.json to public:', e.message);
      }
    }

    res.json({ videos, channelUrl: url, maxVideos: max });
  } catch (err) {
    console.error('[YouTube channel]', err);
    let message = err.message || 'Failed to fetch channel data';
    // Parse YouTube API error JSON if present (e.g. "API has not been used in project...")
    const jsonMatch = message.match(/\{[\s\S]*"error"[\s\S]*\}/);
    if (jsonMatch) {
      try {
        const parsed = JSON.parse(jsonMatch[0]);
        const msg = parsed?.error?.errors?.[0]?.message || parsed?.error?.message || message;
        message = msg;
      } catch (_) {}
    }
    res.status(500).json({ error: message });
  }
});

// ── Messages ─────────────────────────────────────────────────────────────────

app.post('/api/messages', async (req, res) => {
  try {
    const { session_id, role, content, imageData, charts, toolCalls } = req.body;
    if (!session_id || !role || content === undefined)
      return res.status(400).json({ error: 'session_id, role, content required' });
    const msg = {
      role,
      content,
      timestamp: new Date().toISOString(),
      ...(imageData && {
        imageData: Array.isArray(imageData) ? imageData : [imageData],
      }),
      ...(charts?.length && { charts }),
      ...(toolCalls?.length && { toolCalls }),
    };
    await getCollection('sessions').updateOne(
      { _id: toSessionId(session_id) },
      { $push: { messages: msg } }
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/messages', async (req, res) => {
  try {
    const { session_id } = req.query;
    if (!session_id) return res.status(400).json({ error: 'session_id required' });
    const doc = await getCollection('sessions').findOne({ _id: toSessionId(session_id) });
    const raw = doc?.messages || [];
    const msgs = raw.map((m, i) => {
      const arr = m.imageData
        ? Array.isArray(m.imageData)
          ? m.imageData
          : [m.imageData]
        : [];
      return {
        id: `${doc._id}-${i}`,
        role: m.role,
        content: m.content,
        timestamp: m.timestamp,
        images: arr.length
          ? arr.map((img) => ({ data: img.data, mimeType: img.mimeType }))
          : undefined,
        charts: m.charts?.length ? m.charts : undefined,
        toolCalls: m.toolCalls?.length ? m.toolCalls : undefined,
      };
    });
    res.json(msgs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────

const PORT = process.env.SERVER_PORT || process.env.PORT || 3001;

connect()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Server on http://localhost:${PORT}`);
      const hasYouTube = !!(process.env.YOUTUBE_API_KEY || process.env.REACT_APP_YOUTUBE_API_KEY);
      console.log(`YouTube API key: ${hasYouTube ? 'configured' : 'NOT SET (add YOUTUBE_API_KEY to .env)'}`);
    });
  })
  .catch((err) => {
    console.error('MongoDB connection failed:', err.message);
    process.exit(1);
  });
