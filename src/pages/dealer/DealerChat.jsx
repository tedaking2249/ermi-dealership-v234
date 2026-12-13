import { useState } from 'react';
import { useChat } from '../../context/ChatContext';
import ChatShell from '../../components/chat/ChatShell';
import ChatList, { formatListTime } from '../../components/chat/ChatList';
import ChatWindow from '../../components/chat/ChatWindow';
import './DealerChat.css';

const DEALER_QUICK_REPLIES = ["It's available", 'Sure', 'If you are interested Call 0974382254'];

function DealerChat() {
  const { conversations, chatLoading, chatError, unreadOf, markRead } = useChat();
  const [activeId, setActiveId] = useState(null);
  const [search, setSearch] = useState('');
  const active = conversations.find((c) => c.id === activeId);
  const q = search.trim().toLowerCase();

  const handleSelect = (conversationId) => {
    setActiveId(conversationId);
    markRead(conversationId);
  };

  const items = conversations
    .filter((c) => {
      if (!q) return true;
      return [c.buyerName, c.vehicleName, c.lastMessage]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(q));
    })
    .map((c) => ({
      id: c.id,
      name: c.buyerName ? c.buyerName : 'Customer',
      vehicle: c.vehicleName ? c.vehicleName : 'General inquiry',
      preview: c.lastMessage ? c.lastMessage : 'No messages yet',
      time: formatListTime(c),
      unread: unreadOf(c),
    }));

  const list = (
    <ChatList
      title="Messages"
      search={search}
      onSearch={setSearch}
      searchPlaceholder="Search conversations"
      items={items}
      activeId={activeId}
      onSelect={handleSelect}
      loading={chatLoading}
      loadingText="Loading conversations..."
      emptyText="No conversations yet."
      error={chatError}
    />
  );

  const main = active ? (
    <ChatWindow
      key={active.id}
      conversationId={active.id}
      title={active.buyerName ? active.buyerName : 'Customer'}
      quickReplies={DEALER_QUICK_REPLIES}
      onBack={() => setActiveId(null)}
    />
  ) : (
    <div className="ec-placeholder">
      <span>Select a conversation to view messages.</span>
    </div>
  );

  return <ChatShell chatOpen={Boolean(active)} list={list} main={main} />;
}

export default DealerChat;
