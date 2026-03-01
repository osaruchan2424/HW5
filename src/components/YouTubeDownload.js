import { useState, useRef, useEffect } from 'react';
import './YouTubeDownload.css';

const API = process.env.REACT_APP_API_URL || '';
const RESULT_STORAGE_KEY = 'chatapp_yt_result';

function loadStoredResult() {
  try {
    const raw = sessionStorage.getItem(RESULT_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export default function YouTubeDownload({ user, onLogout }) {
  const [channelUrl, setChannelUrl] = useState('https://www.youtube.com/@veritasium');
  const [maxVideos, setMaxVideos] = useState(10);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(() => loadStoredResult());
  const resultRef = useRef(null);

  useEffect(() => {
    if (result?.videos?.length && resultRef.current) {
      resultRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [result]);

  const handleDownload = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    setError('');
    setResult(null);
    try {
      sessionStorage.removeItem(RESULT_STORAGE_KEY);
    } catch (_) {}
    setLoading(true);
    try {
      const res = await fetch(
        `${API}/api/youtube/channel?url=${encodeURIComponent(channelUrl)}&max=${Math.min(100, Math.max(1, maxVideos))}`
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || res.statusText);
      try {
        sessionStorage.setItem(RESULT_STORAGE_KEY, JSON.stringify(data));
      } catch (_) {}
      setResult(data);
    } catch (err) {
      const msg = err.message || 'Download failed';
      if (msg.includes('YOUTUBE_API_KEY')) {
        setError(
          'YouTube API key not set. Add YOUTUBE_API_KEY to chatapp_websearch_code/.env. ' +
          'Get a key: Google Cloud Console → APIs & Services → Credentials → Create credentials → API key. ' +
          'Then enable "YouTube Data API v3" in the API Library. Restart the app after editing .env.'
        );
      } else if (msg.includes('has not been used') || msg.includes('accessNotConfigured') || msg.includes('Access Not Configured')) {
        setError(
          'YouTube Data API v3 is not enabled for your project. In Google Cloud Console go to APIs & Services → Library, search for "YouTube Data API v3", open it, and click Enable. Then try again.'
        );
      } else if (msg.includes('exceeded') || msg.includes('quota') || msg.includes('Quota')) {
        setError(
          'YouTube API quota exceeded. The free tier has a daily limit. Wait until tomorrow or use a different Google Cloud project with quota. Error: ' + msg
        );
      } else if (msg.includes('API key not valid') || msg.includes('invalid') || msg.includes('403')) {
        setError(
          'YouTube API key rejected (invalid or restricted). In Cloud Console → Credentials, open your API key: set Application restrictions to None (or add http://localhost:3000), and under API restrictions allow "YouTube Data API v3". Error: ' + msg
        );
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadJson = () => {
    if (!result?.videos) return;
    const blob = new Blob([JSON.stringify({ channelUrl: result.channelUrl, maxVideos: result.maxVideos, videos: result.videos }, null, 2)], {
      type: 'application/json',
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'channel_data.json';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="yt-download-layout">
      <aside className="yt-download-sidebar">
        <div className="sidebar-top">
          <h1 className="sidebar-title">YouTube AI Chat</h1>
        </div>
        <div className="sidebar-footer">
          <span className="sidebar-username">{user?.username}</span>
          <button onClick={onLogout} className="sidebar-logout">
            Log out
          </button>
        </div>
      </aside>
      <main className="yt-download-main">
        <header className="yt-download-header">
          <h2>YouTube Channel Download</h2>
          <p className="yt-download-subtitle">
            Enter a YouTube channel URL to download video metadata (title, description, duration, views, likes, comments, URL).
            Transcript is included when available.
          </p>
          <p className="yt-download-hint">
            Requires <code>YOUTUBE_API_KEY</code> in <code>chatapp_websearch_code/.env</code>. Get one in Google Cloud Console (Credentials → API key, then enable YouTube Data API v3).
          </p>
        </header>
        <div className="yt-download-card">
          <label className="yt-download-label">Channel URL</label>
          <input
            type="url"
            className="yt-download-input"
            placeholder="https://www.youtube.com/@channelname"
            value={channelUrl}
            onChange={(e) => setChannelUrl(e.target.value)}
            disabled={loading}
          />
          <label className="yt-download-label">Max videos (1–100)</label>
          <input
            type="number"
            min={1}
            max={100}
            className="yt-download-input yt-download-number"
            value={maxVideos}
            onChange={(e) => setMaxVideos(parseInt(e.target.value, 10) || 10)}
            disabled={loading}
          />
          {error && <p className="yt-download-error">{error}</p>}
          <button
            type="button"
            className="yt-download-btn"
            onClick={handleDownload}
            disabled={loading}
          >
            {loading ? 'Downloading…' : 'Download Channel Data'}
          </button>
          {loading && (
            <div className="yt-download-progress-wrap">
              <div className="yt-download-progress" />
            </div>
          )}
          {result && !loading && (
            <div className="yt-download-result" ref={resultRef}>
              <p className="yt-download-result-meta">
                Fetched {result.videos?.length ?? 0} videos from channel.
              </p>
              <button type="button" className="yt-download-json-btn" onClick={handleDownloadJson}>
                Download JSON file
              </button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
