import { Fragment, useState, useRef, useEffect, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, Link } from 'react-router-dom';
import {
  FiArrowLeft, FiPaperclip, FiSend, FiImage, FiFile, FiTrash2, FiSlash, FiExternalLink, FiEdit2, FiX, FiCheck,
} from 'react-icons/fi';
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
import { initialsOf, avatarColor } from './ChatList';
import './ChatWindow.css';

const DEFAULT_QUICK = ['Is it still available?', 'Test drive?', 'Final price?'];

function formatTime(timestamp) {
  if (!timestamp || !timestamp.toDate) return '';
  return timestamp.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDateLabel(timestamp) {
  if (!timestamp || !timestamp.toDate) return '';
  const date = timestamp.toDate();
  const today = new Date();
  if (date.toDateString() === today.toDateString()) return 'Today';
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function sameDay(a, b) {
  if (!a || !a.toDate) return false;
  if (!b || !b.toDate) return false;
  return a.toDate().toDateString() === b.toDate().toDateString();
}

function ChatWindow({ conversationId, title, conversationLabel, onBack, quickReplies }) {
  const { user } = useAuth();
  const {
    conversations, sendMessage, sendVoiceMessage, sendAttachmentMessage,
    deleteMessage, editMessage, markRead, unreadOf,
  } = useChat();
  const { vehicles } = useVehicles();
  const messages = useMessages(conversationId);
  const navigate = useNavigate();
  const isStaff = Boolean(user) && user.role === 'admin';

  const [text, setText] = useState('');
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const [attachBusy, setAttachBusy] = useState(false);
  const [attachError, setAttachError] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [confirmMsg, setConfirmMsg] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [editing, setEditing] = useState(null);

  const canvasRef = useRef(null);
  const taRef = useRef(null);
  const attachRef = useRef(null);
  const photoInputRef = useRef(null);
  const fileInputRef = useRef(null);
  const stick = useRef(true);
  const first = useRef(true);

  const conversation = conversations.find((c) => c.id === conversationId);
  const unread = conversation ? unreadOf(conversation) : 0;
  const vehicle = conversation ? vehicles.find((v) => String(v.id) === String(conversation.vehicleId)) : null;
  const name = title ? title : String(conversationLabel ? conversationLabel : 'Conversation').split(/\s[–—-]\s/)[0];
  const quick = quickReplies ? quickReplies : DEFAULT_QUICK;
  const canSend = text.trim().length > 0;

  useEffect(() => {
    if (unread > 0) markRead(conversationId);
  }, [unread, conversationId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Only the message list scrolls. Stay at the bottom unless the reader scrolled up.
  const onCanvasScroll = () => {
    const el = canvasRef.current;
    if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const last = messages[messages.length - 1];
    const mine = last && String(last.senderId) === String(user ? user.id : '');
    const shouldScroll = first.current ? true : (stick.current ? true : Boolean(mine));
    if (shouldScroll) {
      el.scrollTo({ top: el.scrollHeight, behavior: first.current ? 'auto' : 'smooth' });
      if (messages.length > 0) first.current = false;
    }
  }, [messages]); // eslint-disable-line react-hooks/exhaustive-deps

  // When the list gets shorter or taller (keyboard, window resize) keep the latest message in view
  useEffect(() => {
    const el = canvasRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => {
      if (stick.current) el.scrollTop = el.scrollHeight;
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // The message box grows with the text, up to a few lines
  useLayoutEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = Math.min(ta.scrollHeight, 120) + 'px';
  }, [text]);

  // Close the attach menu when tapping elsewhere
  useEffect(() => {
    if (!menuOpen) return undefined;
    const onDown = (e) => {
      if (attachRef.current && !attachRef.current.contains(e.target)) setMenuOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [menuOpen]);

  const keepBottom = () => {
    const el = canvasRef.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  };

  const startEdit = (msg) => {
    setEditing(msg);
    setText(msg.text ? msg.text : '');
    setSelectedId(null);
    setMenuOpen(false);
    if (taRef.current) taRef.current.focus();
  };

  const cancelEdit = () => {
    setEditing(null);
    setText('');
  };

  const submit = async () => {
    const clean = text.trim();
    if (!clean) return;
    if (editing) {
      const target = editing;
      const isLast = messages.length > 0 && messages[messages.length - 1].id === target.id;
      setEditing(null);
      setText('');
      if (clean !== target.text) await editMessage(conversationId, target, clean, isLast);
      return;
    }
    sendMessage(conversationId, clean);
    setText('');
    stick.current = true;
    if (taRef.current) taRef.current.focus();
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    submit();
  };

  const onKeyDown = (e) => {
    if (e.key === 'Escape' && editing) {
      cancelEdit();
      return;
    }
    if (e.key !== 'Enter' || e.shiftKey) return;
    // Enter sends with a mouse and keyboard; on a phone Enter adds a new line
    if (window.matchMedia('(pointer: fine)').matches) {
      e.preventDefault();
      submit();
    }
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

  const confirmDelete = async () => {
    if (!confirmMsg) return;
    setDeleting(true);
    await deleteMessage(conversationId, confirmMsg.msg, confirmMsg.isLast);
    setDeleting(false);
    setConfirmMsg(null);
    setSelectedId(null);
  };

  const handleBack = () => {
    if (onBack) onBack();
    else navigate(-1);
  };

  const renderBody = (msg) => {
    if (msg.deleted) {
      return (
        <p className="ec-deleted">
          <FiSlash /> This message was deleted
        </p>
      );
    }
    if (msg.type === 'voice') return <VoiceMessage url={msg.audioUrl} duration={msg.duration} />;
    if (msg.type === 'image') {
      return (
        <a href={msg.imageUrl} target="_blank" rel="noopener noreferrer" className="ec-image-link">
          <img src={msg.imageUrl} alt={msg.fileName ? msg.fileName : 'Photo'} className="ec-image" onLoad={keepBottom} />
        </a>
      );
    }
    if (msg.type === 'file') {
      return (
        <a href={msg.fileUrl} target="_blank" rel="noopener noreferrer" className="ec-file">
          <FiFile />
          <span className="ec-file-info">
            <strong>{msg.fileName ? msg.fileName : 'File'}</strong>
            <small>{formatFileSize(msg.fileSize)}</small>
          </span>
        </a>
      );
    }
    return <p className="ec-text">{msg.text}</p>;
  };

  return (
    <div className="ec-chat">
      <div className="ec-chat-head">
        <button type="button" className="ec-back" onClick={handleBack} aria-label="Back">
          <FiArrowLeft />
        </button>
        <span className="ec-avatar ec-head-avatar" style={{ background: avatarColor(name) }} aria-hidden="true">
          {initialsOf(name)}
        </span>
        <h3 className="ec-head-name">{name}</h3>
        {vehicle && (
          <Link to={'/inventory/' + vehicle.id} className="ec-head-link" title="View car" aria-label="View car">
            <FiExternalLink />
          </Link>
        )}
      </div>

      <div className="ec-canvas" ref={canvasRef} onScroll={onCanvasScroll}>
        <div className="ec-thread">
          {messages.length === 0 && (
            <div className="ec-empty"><span>No messages yet. Say hello!</span></div>
          )}
          {messages.map((msg, index) => {
            const own = String(msg.senderId) === String(user ? user.id : '');
            const prev = index > 0 ? messages[index - 1] : null;
            const showDivider = prev ? !sameDay(prev.createdAt, msg.createdAt) : true;
            const grouped = Boolean(prev) && !showDivider && prev.senderId === msg.senderId;
            const deletable = !msg.deleted && (own || isStaff);
            const editable = own && !msg.deleted && (!msg.type || msg.type === 'text');
            const editBtn = editable ? (
              <button
                type="button"
                className="ec-del ec-act-edit"
                aria-label="Edit message"
                onClick={(e) => {
                  e.stopPropagation();
                  startEdit(msg);
                }}
              >
                <FiEdit2 />
              </button>
            ) : null;
            const delBtn = deletable ? (
              <button
                type="button"
                className="ec-del"
                aria-label="Delete message"
                onClick={(e) => {
                  e.stopPropagation();
                  setConfirmMsg({ msg, isLast: index === messages.length - 1 });
                }}
              >
                <FiTrash2 />
              </button>
            ) : null;
            return (
              <Fragment key={msg.id}>
                {showDivider && (
                  <div className="ec-date"><span>{formatDateLabel(msg.createdAt)}</span></div>
                )}
                <div className={'ec-row ' + (own ? 'own' : 'other') + (grouped ? ' grouped' : '') + (selectedId === msg.id ? ' is-selected' : '')}>
                  {own && editBtn}
                  {own && delBtn}
                  <div
                    className={'tg-bubble ec-bubble ' + (own ? 'own' : 'other') + (msg.deleted ? ' deleted' : '')}
                    onClick={() => setSelectedId(selectedId === msg.id ? null : msg.id)}
                  >
                    {renderBody(msg)}
                    <span className="ec-meta">
                      {msg.edited && !msg.deleted && <span className="ec-edited">edited</span>}
                      {formatTime(msg.createdAt)}
                      {own && !msg.deleted && <span className="ec-tick">{'✓✓'}</span>}
                    </span>
                  </div>
                  {!own && delBtn}
                </div>
              </Fragment>
            );
          })}
        </div>
      </div>

      {voiceBusy && <p className="voice-status">Sending voice message...</p>}
      {voiceError && <p className="voice-error" role="alert">{voiceError}</p>}
      {attachBusy && <p className="voice-status">Sending attachment...</p>}
      {attachError && <p className="voice-error" role="alert">{attachError}</p>}

      {!canSend && !editing && quick.length > 0 && (
        <div className="ec-quick">
          {quick.map((reply) => (
            <button
              key={reply}
              type="button"
              className="ec-chip"
              onClick={() => {
                setText(reply);
                if (taRef.current) taRef.current.focus();
              }}
            >
              {reply}
            </button>
          ))}
        </div>
      )}

      {editing && (
        <div className="ec-edit-bar">
          <FiEdit2 />
          <span className="ec-edit-text">
            <strong>Edit message</strong>
            <small>{editing.text}</small>
          </span>
          <button type="button" className="ec-edit-cancel" onClick={cancelEdit} aria-label="Cancel editing">
            <FiX />
          </button>
        </div>
      )}

      <form className="tg-input-bar ec-composer" onSubmit={handleSubmit}>
        <div className="ec-attach-wrap" ref={attachRef}>
          <button
            type="button"
            className="ec-icon-btn"
            aria-label="Attach file or photo"
            aria-expanded={menuOpen}
            disabled={attachBusy}
            onClick={() => setMenuOpen(!menuOpen)}
          >
            <FiPaperclip />
          </button>
          {menuOpen && (
            <div className="ec-attach-menu" role="menu">
              <button type="button" role="menuitem" onClick={() => photoInputRef.current && photoInputRef.current.click()}>
                <FiImage /> Photo
              </button>
              <button type="button" role="menuitem" onClick={() => fileInputRef.current && fileInputRef.current.click()}>
                <FiFile /> File
              </button>
            </div>
          )}
        </div>
        <input ref={photoInputRef} type="file" accept={PHOTO_TYPES} style={{ display: 'none' }} onChange={(e) => handlePick(e, 'image')} />
        <input ref={fileInputRef} type="file" accept={FILE_TYPES} style={{ display: 'none' }} onChange={(e) => handlePick(e, 'file')} />

        <div className="ec-field">
          <textarea
            ref={taRef}
            rows={1}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Message"
            aria-label="Message"
          />
        </div>

        <button
          type="submit"
          className="tg-send-btn ec-send"
          disabled={!canSend}
          aria-label={editing ? 'Save changes' : 'Send message'}
          onMouseDown={(e) => e.preventDefault()}
        >
          {editing ? <FiCheck /> : <FiSend />}
        </button>
        <VoiceInput hidden={canSend || Boolean(editing)} disabled={voiceBusy} onSend={handleVoice} onError={setVoiceError} />
      </form>

      {confirmMsg && createPortal(
        <div className="ec-confirm-back" onClick={() => (deleting ? null : setConfirmMsg(null))}>
          <div className="ec-confirm" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <h4>Delete message?</h4>
            <p>This removes the message for everyone in this chat.</p>
            <div className="ec-confirm-actions">
              <button type="button" className="ec-confirm-cancel" onClick={() => setConfirmMsg(null)} disabled={deleting}>
                Cancel
              </button>
              <button type="button" className="ec-confirm-delete" onClick={confirmDelete} disabled={deleting}>
                {deleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

export default ChatWindow;
