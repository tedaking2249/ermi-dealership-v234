import './ChatShell.css';

const PALETTE = ['#2563eb', '#0d9488', '#7c3aed', '#db2777', '#ea580c', '#16a34a', '#0891b2', '#c026d3'];

export function initialsOf(label) {
  const words = String(label ? label : '?').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

export function avatarColor(label) {
  const s = String(label ? label : '?');
  let h = 0;
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

export function formatListTime(conversation) {
  const ts = conversation.lastMessageAt;
  if (!ts || !ts.toDate) return '';
  const date = ts.toDate();
  const now = new Date();
  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  const weekAgo = new Date();
  weekAgo.setDate(now.getDate() - 7);
  if (date > weekAgo) return date.toLocaleDateString([], { weekday: 'short' });
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

// items: [{ id, name, vehicle, preview, time, unread }]
function ChatList({
  title, search, onSearch, searchPlaceholder, items, activeId, onSelect,
  loading, loadingText, emptyText, error,
}) {
  return (
    <div className="ec-list">
      <div className="ec-list-head">
        <h1>{title}</h1>
        <input
          type="search"
          className="ec-search"
          placeholder={searchPlaceholder}
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          aria-label={searchPlaceholder}
        />
      </div>
      {error ? <p className="ec-error" role="alert">{error}</p> : null}
      <div className="ec-list-scroll">
        {loading && items.length === 0 && <p className="ec-list-empty">{loadingText}</p>}
        {!loading && items.length === 0 && <p className="ec-list-empty">{emptyText}</p>}
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            className={'ec-item' + (activeId === item.id ? ' active' : '') + (item.unread > 0 ? ' unread' : '')}
            onClick={() => onSelect(item.id)}
          >
            <span className="ec-avatar" style={{ background: avatarColor(item.name) }}>
              {initialsOf(item.name)}
            </span>
            <span className="ec-item-body">
              <span className="ec-item-row">
                <span className="ec-item-name">{item.name}</span>
                <span className="ec-item-time">{item.time}</span>
              </span>
              <span className="ec-item-vehicle">{item.vehicle}</span>
              <span className="ec-item-row">
                <span className="ec-item-preview">{item.preview}</span>
                {item.unread > 0 && <span className="ec-badge">{item.unread}</span>}
              </span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

export default ChatList;
