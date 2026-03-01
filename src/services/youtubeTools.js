// ── YouTube channel JSON tool declarations (for Gemini function calling) ─────
// Used when the user has loaded channel JSON (e.g. from drag-drop or download).
// All four tools must be described in public/prompt_chat.txt.

const NUMERIC_NOTE = 'Use the exact field name from the channel JSON (e.g. viewCount, likeCount, commentCount, duration as seconds).';

export const YOUTUBE_TOOL_DECLARATIONS = [
  {
    name: 'compute_stats_json',
    description:
      'Compute summary statistics (mean, median, standard deviation, min, max) for one numeric field in the loaded YouTube channel data. ' +
      'Use when the user asks for stats, averages, or distribution of a metric (e.g. "average views", "stats for likes", "how many comments"). ' +
      'Valid fields in channel JSON: viewCount, likeCount, commentCount, durationSeconds (use durationSeconds for video length in seconds). ' + NUMERIC_NOTE,
    parameters: {
      type: 'OBJECT',
      properties: {
        field: {
          type: 'STRING',
          description: 'The numeric field to summarize. Use: viewCount, likeCount, commentCount, or durationSeconds.',
        },
      },
      required: ['field'],
    },
  },
  {
    name: 'plot_metric_vs_time',
    description:
      'Plot any numeric field (e.g. views, likes, comments) vs time for the channel videos. ' +
      'Produces a line chart in the chat. Use when the user asks to visualize a metric over time. ' + NUMERIC_NOTE,
    parameters: {
      type: 'OBJECT',
      properties: {
        metricField: {
          type: 'STRING',
          description: 'Numeric field to plot on the y-axis (e.g. viewCount, likeCount, commentCount).',
        },
        timeField: {
          type: 'STRING',
          description: 'Time field for the x-axis (e.g. releaseDate or publishedAt). Default: releaseDate.',
        },
      },
      required: ['metricField'],
    },
  },
  {
    name: 'play_video',
    description:
      'Play or open a video from the loaded channel data. Displays a clickable card with title and thumbnail that opens the video in a new tab on YouTube. ' +
      'The user can specify which video by title (e.g. "play the asbestos video"), by position (e.g. "play the first video"), or by metric (e.g. "most viewed").',
    parameters: {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING', description: 'Full or partial title of the video to play.' },
        index: {
          type: 'NUMBER',
          description: '1-based index (e.g. 1 = first video, 2 = second). Use when user says "first", "second", etc.',
        },
        sortBy: {
          type: 'STRING',
          description: 'Open the top video by this metric (e.g. viewCount, likeCount). Use with orderDescending.',
        },
        orderDescending: {
          type: 'BOOLEAN',
          description: 'When using sortBy: true = highest first (e.g. most viewed), false = lowest first.',
        },
      },
      required: [],
    },
  },
  {
    name: 'generateImage',
    description:
      'Generate an image from a text prompt and an optional anchor/reference image. The generated image is displayed in the chat; the user can download it and click to enlarge. ' +
      'Use when the user asks to create or generate an image from a description, or to modify an image they provided.',
    parameters: {
      type: 'OBJECT',
      properties: {
        prompt: {
          type: 'STRING',
          description: 'Text description of the image to generate.',
        },
        anchorImageBase64: {
          type: 'STRING',
          description: 'Optional base64-encoded reference image (e.g. when the user attached an image to modify or use as style).',
        },
      },
      required: ['prompt'],
    },
  },
];

// ── Normalize numeric field name (camelCase or snake_case) ───────────────────
function resolveNumericField(videos, name) {
  if (!videos?.length || !name) return name;
  const first = videos[0];
  const keys = Object.keys(first);
  if (keys.includes(name)) return name;
  const norm = (s) => s.toLowerCase().replace(/[\s_-]+/g, '');
  const target = norm(name);
  return keys.find((k) => norm(k) === target) || name;
}

function numericValues(videos, field) {
  return videos
    .map((v) => {
      const val = v[field];
      if (typeof val === 'number' && !isNaN(val)) return val;
      if (typeof val === 'string') return parseFloat(val);
      return null;
    })
    .filter((v) => v != null && !isNaN(v));
}

const median = (sorted) =>
  sorted.length === 0
    ? null
    : sorted.length % 2 === 0
      ? (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2
      : sorted[Math.floor(sorted.length / 2)];

const fmt = (n) => (n == null ? null : Number(n.toFixed(4)));

// ── Execute a YouTube tool; returns result object (or chart payload for UI) ───
export function executeYouTubeTool(toolName, args, videos, options = {}) {
  if (!Array.isArray(videos)) return { error: 'No channel JSON loaded' };

  switch (toolName) {
    case 'compute_stats_json': {
      const field = resolveNumericField(videos, args.field);
      const vals = numericValues(videos, field);
      const numericKeys = videos.length
        ? Object.keys(videos[0]).filter((k) => {
            const v = videos[0][k];
            return typeof v === 'number' && !isNaN(v) || (typeof v === 'string' && !isNaN(parseFloat(v)));
          })
        : [];
      if (vals.length === 0)
        return {
          error: `No numeric values for "${field}". Available numeric fields in this data: ${numericKeys.length ? numericKeys.join(', ') : 'viewCount, likeCount, commentCount, durationSeconds'}.`,
        };
      const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
      const sorted = [...vals].sort((a, b) => a - b);
      const variance = vals.reduce((a, b) => a + (b - mean) ** 2, 0) / vals.length;
      const std = Math.sqrt(variance);
      const min = Math.min(...vals);
      const max = Math.max(...vals);
      const formatNum = (n) => (n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(2) + 'K' : String(n));
      return {
        field,
        count: vals.length,
        mean: fmt(mean),
        median: fmt(median(sorted)),
        std: fmt(std),
        min,
        max,
        summary: `${field}: n=${vals.length}, mean=${formatNum(mean)}, median=${formatNum(median(sorted))}, min=${formatNum(min)}, max=${formatNum(max)}, std=${fmt(std)}`,
      };
    }

    case 'plot_metric_vs_time': {
      const metricField = resolveNumericField(videos, args.metricField);
      const timeField = args.timeField || 'releaseDate';
      const timeKey = resolveTimeField(videos, timeField);
      const vals = numericValues(videos, metricField);
      if (vals.length === 0)
        return { error: `No numeric values for metric "${metricField}".` };

      const withTime = videos
        .map((v) => {
          const t = v[timeKey] || v.releaseDate || v.publishedAt;
          const x = parseTime(t);
          const y = parseFloat(v[metricField]);
          if (x == null || isNaN(y)) return null;
          return { time: t, x, y };
        })
        .filter(Boolean)
        .sort((a, b) => a.x - b.x);

      const data = withTime.map((d) => ({
        time: d.time,
        label: formatTimeLabel(d.time),
        [metricField]: d.y,
      }));
      return {
        _chartType: 'metricVsTime',
        data,
        metricField,
        timeField: timeKey,
      };
    }

    case 'play_video': {
      let list = [...videos];
      if (args.sortBy) {
        const key = resolveNumericField(videos, args.sortBy);
        const desc = args.orderDescending !== false;
        list = list.sort((a, b) => {
          const av = parseFloat(a[key]) || 0;
          const bv = parseFloat(b[key]) || 0;
          return desc ? bv - av : av - bv;
        });
      }
      let video = null;
      if (args.index != null && args.index >= 1) {
        video = list[args.index - 1];
      } else if (args.title) {
        const lower = args.title.toLowerCase();
        video = list.find(
          (v) => (v.title || '').toLowerCase().includes(lower)
        );
      }
      if (!video) video = list[0];
      if (!video)
        return { error: 'No video found. Specify title, index, or sortBy.' };
      const videoId = video.videoId || (video.videoUrl && video.videoUrl.match(/(?:v=|\/)([a-zA-Z0-9_-]{11})(?:\?|&|$)/)?.[1]) || null;
      const videoUrl = video.videoUrl || (videoId ? `https://www.youtube.com/watch?v=${videoId}` : null);
      return {
        _displayType: 'play_video',
        title: video.title || 'Video',
        thumbnailUrl: video.thumbnailUrl || null,
        videoUrl,
        videoId,
      };
    }

    case 'generateImage': {
      // Delegate to optional backend or placeholder
      return options.generateImageFn
        ? options.generateImageFn(args)
        : { _displayType: 'generated_image', placeholder: true, prompt: args.prompt };
    }

    default:
      return { error: `Unknown tool: ${toolName}` };
  }
}

function resolveTimeField(videos, name) {
  if (!videos?.length) return name || 'releaseDate';
  const first = videos[0];
  const keys = Object.keys(first);
  const want = (name || 'releaseDate').toLowerCase();
  if (keys.includes(name)) return name;
  if (keys.includes('releaseDate')) return 'releaseDate';
  if (keys.includes('publishedAt')) return 'publishedAt';
  return keys.find((k) => k.toLowerCase().includes('date') || k.toLowerCase().includes('time')) || 'releaseDate';
}

function parseTime(t) {
  if (!t) return null;
  const d = new Date(t);
  return isNaN(d.getTime()) ? null : d.getTime();
}

function formatTimeLabel(t) {
  if (!t) return '';
  const d = new Date(t);
  return isNaN(d.getTime()) ? String(t) : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: '2-digit' });
}
