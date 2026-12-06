import React, { useState, useEffect, useRef } from 'react';
import { getRealtimeHttpBase } from '../../utils/realtimeConfig';
import { soundEffects } from '../../utils/soundEffects';

export default function FriendChatPane({
  sessionId,
  currentUserId,
  currentUserName,
  friendName = 'Friend',
  socketHook
}) {
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const chatEndRef = useRef(null);

  const { sendChatMessage, onChatReceived } = socketHook || {};

  // Auto scroll feed
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Fetch session chat history on mount/sessionId change
  useEffect(() => {
    if (!sessionId) return;
    let isMounted = true;
    fetch(`${getRealtimeHttpBase()}/api/chat/session/${encodeURIComponent(sessionId)}`)
      .then((res) => res.json())
      .then((data) => {
        if (isMounted && data.success && Array.isArray(data.messages)) {
          setMessages(data.messages);
        }
      })
      .catch((err) => console.warn('[FriendChat] Failed to fetch chat history:', err));
    return () => {
      isMounted = false;
    };
  }, [sessionId]);

  // Listen for real-time text chat messages over socket
  useEffect(() => {
    if (!onChatReceived) return;
    const unsub = onChatReceived((newMsg) => {
      console.log('[FriendChat] Real-time message received:', newMsg);
      setMessages((prev) => {
        if (prev.some((m) => m.messageId === newMsg.messageId)) return prev;
        return [...prev, newMsg];
      });
    });
    return () => {
      if (typeof unsub === 'function') unsub();
    };
  }, [onChatReceived]);

  const handleSend = (e) => {
    if (e) e.preventDefault();
    if (!inputText.trim() || !sessionId || !sendChatMessage) return;

    const textToSend = inputText.trim();
    setInputText('');
    soundEffects.playChatSent();

    sendChatMessage(sessionId, textToSend, (res) => {
      if (!res || !res.success) {
        console.error('[FriendChat] Failed to send chat message');
      }
    });
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        backgroundColor: 'var(--bg-secondary)',
        borderRadius: '12px',
        border: '1px solid var(--border-color)',
        overflow: 'hidden'
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: '10px 14px',
          backgroundColor: 'var(--bg-tertiary)',
          borderBottom: '1px solid var(--border-color)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}
      >
        <div>
          <h4 style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            Live Text Chat
          </h4>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
            Messaging with {friendName}
          </span>
        </div>
        <span
          style={{
            fontSize: '0.68rem',
            padding: '2px 8px',
            backgroundColor: 'var(--badge-success-bg)',
            color: 'var(--badge-success-text)',
            borderRadius: '10px',
            fontWeight: 600
          }}
        >
          ● Active Session
        </span>
      </div>

      {/* Messages Feed */}
      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '14px',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px'
        }}
      >
        {messages.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '30px 16px', color: 'var(--text-muted)' }}>
            <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
              No messages yet
            </div>
            <p style={{ fontSize: '0.75rem', marginTop: '4px' }}>
              Send a text message below to chat in real-time with <strong>{friendName}</strong>.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMe = msg.senderId === currentUserId;
            return (
              <div
                key={msg.messageId}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: isMe ? 'flex-end' : 'flex-start'
                }}
              >
                <div
                  style={{
                    maxWidth: '85%',
                    backgroundColor: isMe ? 'var(--accent-light)' : 'var(--bg-tertiary)',
                    border: isMe ? '1px solid var(--accent-color)' : '1px solid var(--border-color)',
                    borderRadius: isMe ? '14px 14px 2px 14px' : '14px 14px 14px 2px',
                    padding: '8px 12px',
                    boxShadow: '0 2px 6px rgba(0, 0, 0, 0.15)'
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      marginBottom: '4px',
                      fontSize: '0.72rem'
                    }}
                  >
                    <span style={{ fontWeight: 700, color: isMe ? 'var(--accent-color)' : 'var(--text-primary)' }}>
                      {isMe ? 'You' : msg.senderName || friendName}
                    </span>
                    <span style={{ color: 'var(--text-muted)' }}>
                      {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>

                  <div style={{ fontSize: '0.84rem', color: 'var(--text-primary)', whiteSpace: 'pre-wrap', lineHeight: 1.45 }}>
                    {msg.text}
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={chatEndRef} />
      </div>

      {/* Message Input Footer */}
      <form
        onSubmit={handleSend}
        style={{
          padding: '10px 12px',
          backgroundColor: 'var(--bg-tertiary)',
          borderTop: '1px solid var(--border-color)',
          display: 'flex',
          gap: '8px',
          alignItems: 'center'
        }}
      >
        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={`Message ${friendName}...`}
          style={{
            flex: 1,
            backgroundColor: 'var(--bg-secondary)',
            border: '1px solid var(--border-color)',
            borderRadius: '20px',
            padding: '8px 14px',
            fontSize: '0.82rem',
            color: 'var(--text-primary)',
            outline: 'none'
          }}
        />
        <button
          type="submit"
          disabled={!inputText.trim()}
          style={{
            padding: '8px 14px',
            backgroundColor: 'var(--accent-color)',
            color: '#ffffff',
            border: 'none',
            borderRadius: '20px',
            fontSize: '0.8rem',
            fontWeight: 600,
            cursor: !inputText.trim() ? 'not-allowed' : 'pointer',
            opacity: !inputText.trim() ? 0.6 : 1,
            transition: 'all 0.15s ease'
          }}
        >
          Send
        </button>
      </form>
    </div>
  );
}
