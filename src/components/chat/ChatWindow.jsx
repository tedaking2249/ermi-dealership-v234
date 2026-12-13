import { useState, useRef, useEffect, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, Link } from 'react-router-dom';
import { FiArrowLeft, FiMoreVertical, FiPaperclip, FiSend, FiImage, FiFile } from 'react-icons/fi';
import { useAuth } from '../../context/AuthContext';
import { useChat } from '../../context/ChatContext';
import { useVehicles } from '../../context/VehicleContext';
import useMessages from '../../hooks/useMessages';
import VoiceInput from './VoiceInput';
import VoiceMessage from './VoiceMessage';
import { uploadVoice } from '../../services/voice';
import { getErrorMessage } from '../../services/api';
import {
  MAX_FILE_BYTES, PHOTO_TYPES, FILE_TYPES,
  shrinkImage, uploadChatImage, uploadChatFile, formatFileSize,
} from '../../services/chatAttachments';
import './ChatWindow.css';

const QUICK_REPLIES = ['Is it still available?', 'Test drive?', 'Final price?'];
const PHONE_QUERY = '(max-width: 768px)';

function initials(label) {
  const words = String(label ? label : '?').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

function formatTime(timestamp) {
  if (!timestamp?.toDate) return '';
  return timestamp.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDateLabel(timestamp) {
  if (!timestamp?.toDate) return '';
  const date = timestamp.toDate();
  const today = new Date();
  if (date.toDateString() === today.toDateString()) return 'Today';
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function sameDay(a, b) {
  if (!a?.toDate) return false;
  if (!b?.toDate) return false;
  return a.toDate().toDateString() === b.toDate().toDateString();
}

// Space taken by the site navbar (top) and the bottom tab bar, measured from the real page.
function measureSiteBars() {
  const vh = window.innerHeight;
  let top = 0;
  let bottom = 0;
  document
    .querySelectorAll('header, nav, [class*="navbar" i], [class*="bottom" i], [class*="tabbar" i]')
    .forEach((el) => {
      if (el.closest('.chat-window')) return;
      const cs = window.getComputedStyle(el);
      if (cs.display === 'none') return;
      if (cs.visibility === 'hidden') return;
      const r = el.getBoundingClientRect();
      if (r.height < 1) return;
      if (r.height > 200) return;
      if (r.width < window.innerWidth * 0.9) return;
      const fixedLike = ['fixed', 'sticky'].indexOf(cs.position) >= 0;
      const tag = (el.tagName + ' ' + String(el.className)).toLowerCase();
      const isTopBar = tag.indexOf('nav') >= 0 ? true : tag.indexOf('header') >= 0;
      if (r.top <= 2 && r.bottom > 0 && isTopBar) {
        top = Math.max(top, r.bottom);
      } else if (fixedLike && r.bottom >= vh - 2 && r.top < vh) {
        bottom = Math.max(bottom, vh - r.top);
      }
    });
  return { top, bottom };
}

function ChatWindow({ conversationId, conversationLabel, onBack }) {
  const { user } = useAuth();
  const { conversations, sendMessage, sendVoiceMessage, sendAttachmentMessage, markRead, unreadOf } = useChat();
  const { vehicles } = useVehicles();
  const messages = useMessages(conversationId);
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const [attachBusy, setAttachBusy] = useState(false);
  const [attachError, setAttachError] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const photoInputRef = useRef(null);
  const fileInputRef = useRef(null);
  const [phone, setPhone] = useState(() => window.matchMedia(PHONE_QUERY).matches);
  const canvasRef = useRef(null);
  const stickToBottom = useRef(true);
  const firstScroll = useRef(true);

  const conversation = conversations.find((c) => c.id === conversationId);
  const unread = conversation ? unreadOf(conversation) : 0;
  const vehicle = vehicles.find((v) => String(v.id) === String(conversation?.vehicleId));
  const fallbackName = conversation?.vehicleName ? conversation.vehicleName : '';
  const vehicleTitle = vehicle ? [vehicle.year, vehicle.make, vehicle.model].join(' ') : fallbackName;
  const vehiclePrice = vehicle ? 'ETB ' + Number(vehicle.price).toLocaleString() : '';
  let vehicleImage = '';
  if (vehicle) {
    const firstPhoto = vehicle.photos?.[0] ? vehicle.photos[0] : '';
    vehicleImage = vehicle.image ? vehicle.image : firstPhoto;
  }

  useEffect(() => {
    if (unread > 0) markRead(conversationId);
  }, [unread, conversationId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Follow the phone / desktop breakpoint
  useEffect(() => {
    const mq = window.matchMedia(PHONE_QUERY);
    const onChange = () => setPhone(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Only the message list scrolls (never the page, never scrollIntoView)
  const onCanvasScroll = () => {
    const el = canvasRef.current;
    if (el) stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const last = messages[messages.length - 1];
    const mine = last && String(last.senderId) === String(user?.id);
    const shouldScroll = firstScroll.current ? true : (stickToBottom.current ? true : Boolean(mine));
    if (shouldScroll) {
      el.scrollTo({ top: el.scrollHeight, behavior: firstScroll.current ? 'auto' : 'smooth' });
      if (messages.length > 0) firstScroll.current = false;
    }
  }, [messages]); // eslint-disable-line react-hooks/exhaustive-deps

  // Phone: lock the page, fit the chat between the site navbar and the bottom nav, follow the keyboard
  useLayoutEffect(() => {
    if (!phone) return undefined;
    const root = document.documentElement;
    const vv = window.visualViewport;
    const prevBody = document.body.style.overflow;
    const prevRoot = root.style.overflow;
    document.body.style.overflow = 'hidden';
    root.style.overflow = 'hidden';
    window.scrollTo(0, 0);

    let maxH = 0;
    let lastW = window.innerWidth;
    const apply = () => {
      const bars = measureSiteBars();
      const vh = window.innerHeight;
      const visibleH = vv ? vv.height : vh;
      // Works whether the keyboard only covers the page or shrinks it (Android)
      if (window.innerWidth !== lastW) {
        lastW = window.innerWidth;
        maxH = 0;
      }
      if (maxH === 0) maxH = Math.max(vh, visibleH);
      const keyboardOpen = maxH - visibleH > 120;
      if (!keyboardOpen) maxH = Math.max(vh, visibleH);
      const offTop = vv ? vv.offsetTop : 0;
      const kbBottom = Math.max(0, vh - (offTop + visibleH));
      if (keyboardOpen) root.setAttribute('data-chat-kb', '');
      else root.removeAttribute('data-chat-kb');
      root.style.setProperty('--chat-top', (keyboardOpen ? offTop : bars.top) + 'px');
      root.style.setProperty('--chat-bottom', (keyboardOpen ? kbBottom : bars.bottom) + 'px');
      const el = canvasRef.current;
      if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
    };

    apply();
    const t1 = setTimeout(apply, 250);
    const t2 = setTimeout(apply, 900);
    window.addEventListener('resize', apply);
    window.addEventListener('orientationchange', apply);
    if (vv) {
      vv.addEventListener('resize', apply);
      vv.addEventListener('scroll', apply);
    }
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      window.removeEventListener('resize', apply);
      window.removeEventListener('orientationchange', apply);
      if (vv) {
        vv.removeEventListener('resize', apply);
        vv.removeEventListener('scroll', apply);
      }
      root.style.removeProperty('--chat-top');
      root.style.removeProperty('--chat-bottom');
      root.removeAttribute('data-chat-kb');
      document.body.style.overflow = prevBody;
      root.style.overflow = prevRoot;
    };
  }, [phone]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const clean = text.trim();
    if (!clean) return;
    sendMessage(conversationId, clean);
    setText('');
  };

  const handleVoice = async (blob, seconds) => {
    setVoiceError('');
    setVoiceBusy(true);
    try {
      const uploaded = await uploadVoice(blob);
      const saved = await sendVoiceMessage(conversationId, uploaded.url, uploaded.duration ? uploaded.duration : seconds);
      if (!saved) setVoiceError('The voice message was uploaded but could not be sent. Please try again.');
    } catch (err) {
      setVoiceError(getErrorMessage(err, 'Could not send the voice message. Please try again.'));
    } finally {
      setVoiceBusy(false);
    }
  };

  const keepBottom = () => {
    const el = canvasRef.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  };

  const sendAttachment = async (file, kind) => {
    setAttachError('');
    setAttachBusy(true);
    try {
      let attachment;
      if (kind === 'image') {
        const small = await shrinkImage(file);
        if (small.size > MAX_FILE_BYTES) throw new Error('This photo is too large. Please pick a smaller one.');
        const up = await uploadChatImage(small);
        attachment = { kind: 'image', url: up.url, name: file.name, size: small.size, width: up.width, height: up.height };
      } else {
        if (file.size > MAX_FILE_BYTES) throw new Error('The file must be 4 MB or smaller.');
        const up = await uploadChatFile(file);
        attachment = { kind: 'file', url: up.url, name: up.name ? up.name : file.name, size: up.size ? up.size : file.size };
      }
      const saved = await sendAttachmentMessage(conversationId, attachment);
      if (!saved) setAttachError('It was uploaded but could not be sent. Please try again.');
    } catch (err) {
      setAttachError(getErrorMessage(err, 'Could not send the attachment. Please try again.'));
    } finally {
      setAttachBusy(false);
    }
  };

  const handlePick = (e, kind) => {
    const file = e.target.files ? e.target.files[0] : null;
    e.target.value = '';
    setMenuOpen(false);
    if (file) sendAttachment(file, kind);
  };

  const renderBody = (msg) => {
    if (msg.type === 'voice') {
      return <VoiceMessage url={msg.audioUrl} duration={msg.duration} />;
    }
    if (msg.type === 'image') {
      return (
        <a href={msg.imageUrl} target="_blank" rel="noopener noreferrer" className="tg-attach-image-link">
          <img
            src={msg.imageUrl}
            alt={msg.fileName ? msg.fileName : 'Photo'}
            className="tg-attach-image"
            onLoad={keepBottom}
          />
        </a>
      );
    }
    if (msg.type === 'file') {
      return (
        <a href={msg.fileUrl} target="_blank" rel="noopener noreferrer" className="tg-attach-file">
          <FiFile />
          <span className="tg-attach-file-info">
            <strong>{msg.fileName ? msg.fileName : 'File'}</strong>
            <small>{formatFileSize(msg.fileSize)}</small>
          </span>
        </a>
      );
    }
    return <p className="tg-bubble-text">{msg.text}</p>;
  };

  const handleQuickReply = (reply) => {
    setText(reply);
  };

  const handleBack = () => {
    if (onBack) onBack();
    else navigate(-1);
  };

  const canSend = text.trim().length > 0;

  const chat = (
    <div className="chat-window tg-chat">
      <div className="tg-chat-header">
        <button type="button" className="tg-back-btn" onClick={handleBack} aria-label="Back">
          <FiArrowLeft />
        </button>
        <div className="tg-chat-avatar" aria-hidden="true">
          {initials(conversationLabel)}
          <span className="tg-online-dot" />
        </div>
        <div className="tg-chat-header-text">
          <h3>{conversationLabel ? conversationLabel : 'Conversation'}</h3>
          <span className="tg-chat-status">online</span>
        </div>
        <button type="button" className="tg-menu-btn" aria-label="Options">
          <FiMoreVertical />
        </button>
      </div>
      {vehicleTitle && (
        <div className="tg-vehicle-banner">
          {vehicleImage && <img src={vehicleImage} alt={vehicleTitle} className="tg-vehicle-thumb" />}
          <div className="tg-vehicle-info">
            <strong>{vehicleTitle}</strong>
            {vehiclePrice && <span>{vehiclePrice}</span>}
          </div>
          {vehicle && (
            <Link to={'/inventory/' + vehicle.id} className="tg-view-car-btn">
              View car
            </Link>
          )}
        </div>
      )}
      <div className="tg-chat-canvas" ref={canvasRef} onScroll={onCanvasScroll}>
        {messages.length === 0 && (
          <div className="tg-chat-empty">
            <p>No messages yet. Say hello!</p>
          </div>
        )}
        {messages.map((msg, index) => {
          const own = msg.senderId === String(user.id);
          const prev = index > 0 ? messages[index - 1] : null;
          const showDivider = !prev ? true : !sameDay(prev.createdAt, msg.createdAt);
          return (
            <div key={msg.id} className="tg-bubble-wrap">
              {showDivider && (
                <div className="tg-date-divider">
                  <span>{formatDateLabel(msg.createdAt)}</span>
                </div>
              )}
              <div className={'tg-bubble-row ' + (own ? 'own' : 'other')}>
                <div className={'tg-bubble ' + (own ? 'own' : 'other')}>
                  {!own && <span className="tg-bubble-sender">{msg.senderName}</span>}
                  {renderBody(msg)}
                  <span className="tg-bubble-meta">
                    {formatTime(msg.createdAt)}
                    {own && <span className="tg-read-tick">{'\u2713\u2713'}</span>}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {voiceBusy && <p className="voice-status">Sending voice message...</p>}
      {voiceError && <p className="voice-error" role="alert">{voiceError}</p>}
      {attachBusy && <p className="voice-status">Sending attachment...</p>}
      {attachError && <p className="voice-error" role="alert">{attachError}</p>}

      <div className="tg-quick-replies">
        {QUICK_REPLIES.map((reply) => (
          <button
            key={reply}
            type="button"
            className="tg-quick-chip"
            onClick={() => handleQuickReply(reply)}
          >
            {reply}
          </button>
        ))}
      </div>

      <form className="tg-input-bar" onSubmit={handleSubmit}>
        <VoiceInput hidden={canSend} disabled={voiceBusy} onSend={handleVoice} onError={setVoiceError} />
        <button
          type="button"
          className="tg-attach-btn"
          aria-label="Attach file or photo"
          aria-expanded={menuOpen}
          disabled={attachBusy}
          onClick={() => setMenuOpen(!menuOpen)}
        >
          <FiPaperclip />
        </button>
        {menuOpen && (
          <div className="tg-attach-menu" role="menu">
            <button type="button" role="menuitem" onClick={() => photoInputRef.current && photoInputRef.current.click()}>
              <FiImage /> Photo
            </button>
            <button type="button" role="menuitem" onClick={() => fileInputRef.current && fileInputRef.current.click()}>
              <FiFile /> File
            </button>
          </div>
        )}
        <input
          ref={photoInputRef}
          type="file"
          accept={PHOTO_TYPES}
          style={{ display: 'none' }}
          onChange={(e) => handlePick(e, 'image')}
        />
        <input
          ref={fileInputRef}
          type="file"
          accept={FILE_TYPES}
          style={{ display: 'none' }}
          onChange={(e) => handlePick(e, 'file')}
        />
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Message"
          aria-label="Message"
        />
        <button
          type="submit"
          className="tg-send-btn"
          disabled={!canSend}
          aria-label="Send message"
        >
          <FiSend />
        </button>
      </form>
    </div>
  );

  return phone ? createPortal(chat, document.body) : chat;
}

export default ChatWindow;