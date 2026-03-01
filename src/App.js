import { useState } from 'react';
import Auth from './components/Auth';
import Chat from './components/Chat';
import YouTubeDownload from './components/YouTubeDownload';
import './App.css';

function App() {
  const [user, setUser] = useState(() => {
    try {
      const raw = localStorage.getItem('chatapp_user');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [activeTab, setActiveTab] = useState(() => {
    try {
      return sessionStorage.getItem('chatapp_activeTab') || 'chat';
    } catch {
      return 'chat';
    }
  });

  const setActiveTabPersisted = (tab) => {
    setActiveTab(tab);
    try {
      sessionStorage.setItem('chatapp_activeTab', tab);
    } catch (_) {}
  };

  const handleLogin = (userData) => {
    const u = {
      username: userData.username,
      firstName: userData.firstName || '',
      lastName: userData.lastName || '',
    };
    localStorage.setItem('chatapp_user', JSON.stringify(u));
    setUser(u);
  };

  const handleLogout = () => {
    localStorage.removeItem('chatapp_user');
    setUser(null);
  };

  if (!user) {
    return <Auth onLogin={handleLogin} />;
  }

  return (
    <div className="app-with-tabs">
      <div className="app-tabs">
        <button
          type="button"
          className={`app-tab ${activeTab === 'chat' ? 'active' : ''}`}
          onClick={() => setActiveTabPersisted('chat')}
        >
          Chat
        </button>
        <button
          type="button"
          className={`app-tab ${activeTab === 'youtube' ? 'active' : ''}`}
          onClick={() => setActiveTabPersisted('youtube')}
        >
          YouTube Channel Download
        </button>
      </div>
      {activeTab === 'chat' ? (
        <Chat user={user} onLogout={handleLogout} />
      ) : (
        <YouTubeDownload user={user} onLogout={handleLogout} />
      )}
    </div>
  );
}

export default App;
