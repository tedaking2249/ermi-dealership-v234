import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useChat } from '../context/ChatContext';
import { useLanguage } from '../context/LanguageContext';
import ChatShell from '../components/chat/ChatShell';
import ChatList, { formatListTime } from '../components/chat/ChatList';
import ChatWindow from '../components/chat/ChatWindow';
import './CustomerChat.css';

function CustomerChat() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { conversations, chatLoading, chatError, unreadOf } = useChat();
  const { lang } = useLanguage();
  const [search, setSearch] = useState('');
  const am = lang === 'am';

  const active = conversations.find((c) => c.id === id);
  const q = search.trim().toLowerCase();

  const items = conversations
    .filter((c) => {
      if (!q) return true;
      return [c.dealerName, c.vehicleName, c.lastMessage]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(q));
    })
    .map((c) => ({
      id: c.id,
      name: c.dealerName ? c.dealerName : 'Ermi Dealership',
      vehicle: c.vehicleName ? c.vehicleName : 'General inquiry',
      preview: c.lastMessage ? c.lastMessage : 'No messages yet',
      time: formatListTime(c),
      unread: unreadOf(c),
    }));

  const list = (
    <ChatList
      title={am ? 'መልእክቶች' : 'Messages'}
      search={search}
      onSearch={setSearch}
      searchPlaceholder={am ? 'ንግግሮችን ፈልግ' : 'Search conversations'}
      items={items}
      activeId={id}
      onSelect={(conversationId) => navigate('/chat/' + conversationId)}
      loading={chatLoading}
      loadingText="Loading your conversations..."
      emptyText={'No conversations yet. Visit a vehicle page and click "Chat with Dealer" to start one.'}
      error={chatError}
    />
  );

  const main = active ? (
    <ChatWindow
      key={active.id}
      conversationId={active.id}
      title={active.dealerName ? active.dealerName : 'Ermi Dealership'}
      onBack={() => navigate('/chat')}
    />
  ) : (
    <div className="ec-placeholder">
      <span>{am ? 'ንግግር ይምረጡ' : 'Select a conversation to view messages.'}</span>
    </div>
  );

  return <ChatShell chatOpen={Boolean(active)} list={list} main={main} />;
}

export default CustomerChat;
