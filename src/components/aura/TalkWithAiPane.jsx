import React, { useState, useRef, useEffect, useCallback } from 'react';
import HintLadder from './HintLadder';
import AiVoicePane from './AiVoicePane';
import { useAuth, getUserFirstName } from '../../hooks/useAuth';

// Lightweight Markdown Renderer with Code Blocks and 1-Click Copy
function MarkdownContent({ content }) {
  const [copiedIndex, setCopiedIndex] = useState(null);

  const handleCopyCode = (codeText, idx) => {
    navigator.clipboard.writeText(codeText);
    setCopiedIndex(idx);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  // Parse markdown content by blocks
  const renderFormattedMarkdown = (text) => {
    if (!text) return null;

    // Split text by code blocks ```
    const parts = text.split(/(```[\s\S]*?```)/g);

    return parts.map((part, index) => {
      if (part.startsWith('```') && part.endsWith('```')) {
        // Extract language and code
        const lines = part.slice(3, -3).trim().split('\n');
        let lang = 'code';
        let codeBody = '';

        if (lines.length > 0 && lines[0].trim().match(/^[a-zA-Z0-9_-]+$/)) {
          lang = lines[0].trim();
          codeBody = lines.slice(1).join('\n');
        } else {
          codeBody = lines.join('\n');
        }

        const isCopied = copiedIndex === index;

        return (
          <div
            key={index}
            style={{
              margin: '10px 0',
              borderRadius: '8px',
              backgroundColor: '#0a0a0c',
              border: '1px solid var(--border-color)',
              overflow: 'hidden'
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '4px 10px',
                backgroundColor: 'rgba(255, 255, 255, 0.05)',
                borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
                fontSize: '0.72rem',
                color: 'var(--text-muted)'
              }}
            >
              <span style={{ textTransform: 'uppercase', fontWeight: 600 }}>{lang}</span>
              <button
                onClick={() => handleCopyCode(codeBody, index)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: isCopied ? 'var(--badge-success-text)' : 'var(--text-secondary)',
                  cursor: 'pointer',
                  fontSize: '0.72rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px'
                }}
              >
                {isCopied ? '✓ Copied' : '📋 Copy'}
              </button>
            </div>
            <pre
              style={{
                padding: '10px 12px',
                margin: 0,
                fontSize: '0.8rem',
                fontFamily: "'Fira Code', monospace",
                color: '#e2e8f0',
                overflowX: 'auto',
                lineHeight: 1.45
              }}
            >
              <code>{codeBody}</code>
            </pre>
          </div>
        );
      }

      // Regular text block: format line by line
      const lines = part.split('\n');
      return (
        <div key={index} style={{ lineHeight: 1.5, fontSize: '0.85rem' }}>
          {lines.map((line, lIdx) => {
            const trimmed = line.trim();
            if (!trimmed) return <div key={lIdx} style={{ height: '6px' }} />;

            // Headings
            if (trimmed.startsWith('### ')) {
              return (
                <h4
                  key={lIdx}
                  style={{
                    fontSize: '0.92rem',
                    fontWeight: 700,
                    color: 'var(--text-primary)',
                    marginTop: '10px',
                    marginBottom: '4px'
                  }}
                >
                  {formatInline(trimmed.slice(4))}
                </h4>
              );
            }
            if (trimmed.startsWith('## ')) {
              return (
                <h3
                  key={lIdx}
                  style={{
                    fontSize: '1rem',
                    fontWeight: 700,
                    color: 'var(--text-primary)',
                    marginTop: '12px',
                    marginBottom: '6px'
                  }}
                >
                  {formatInline(trimmed.slice(3))}
                </h3>
              );
            }

            // Bullet list
            if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
              return (
                <div
                  key={lIdx}
                  style={{
                    display: 'flex',
                    gap: '8px',
                    marginLeft: '8px',
                    marginBottom: '4px'
                  }}
                >
                  <span style={{ color: 'var(--accent-color)' }}>•</span>
                  <span>{formatInline(trimmed.slice(2))}</span>
                </div>
              );
            }

            // Numbered list
            const numMatch = trimmed.match(/^(\d+)\.\s+(.*)/);
            if (numMatch) {
              return (
                <div
                  key={lIdx}
                  style={{
                    display: 'flex',
                    gap: '8px',
                    marginLeft: '8px',
                    marginBottom: '4px'
                  }}
                >
                  <span style={{ color: 'var(--accent-color)', fontWeight: 600 }}>{numMatch[1]}.</span>
                  <span>{formatInline(numMatch[2])}</span>
                </div>
              );
            }

            return (
              <p key={lIdx} style={{ marginBottom: '6px' }}>
                {formatInline(line)}
              </p>
            );
          })}
        </div>
      );
    });
  };

  // Helper for **bold** and `inline code`
  const formatInline = (str) => {
    const tokens = str.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
    return tokens.map((token, i) => {
      if (token.startsWith('`') && token.endsWith('`')) {
        return (
          <code
            key={i}
            style={{
              padding: '2px 5px',
              backgroundColor: 'rgba(255, 255, 255, 0.08)',
              borderRadius: '4px',
              fontFamily: "'Fira Code', monospace",
              fontSize: '0.8em',
              color: 'var(--accent-color)'
            }}
          >
            {token.slice(1, -1)}
          </code>
        );
      }
      if (token.startsWith('**') && token.endsWith('**')) {
        return <strong key={i} style={{ color: 'var(--text-primary)' }}>{token.slice(2, -2)}</strong>;
      }
      return token;
    });
  };

  return <div>{renderFormattedMarkdown(content)}</div>;
}

export default function TalkWithAiPane({
  problemSlug,
  problemTitle,
  language,
  code,
  executionState,
  onAiTurnUsed = () => {}
}) {
  const { user, token } = useAuth();
  const currentUserId = user?.userId || 'guest_user';
  const currentUserFirstName = getUserFirstName(user);
  const prevUserKeyRef = useRef(`${currentUserId}:${currentUserFirstName}`);

  // Sub-tabs: 'chat' | 'hints' | 'voice'
  const [subTab, setSubTab] = useState('chat');

  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      sender: 'ai',
      text: `👋 **Hello! I'm AURA AI**, your Socratic pair-programming assistant.\n\nI analyze your code, explain compiler errors, and give you conceptual hints **without spoiling full answers**.\n\nAsk me anything, explore the **Hint Ladder**, or try **AI Voice Dialogue**!`,
      timestamp: new Date().toISOString()
    }
  ]);

  const [inputQuery, setInputQuery] = useState('');
  const [includeCode, setIncludeCode] = useState(true);
  const [includeError, setIncludeError] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [aiModelUsed, setAiModelUsed] = useState(null);
  const [copiedMsgId, setCopiedMsgId] = useState(null);
  const [aiTurnsCount, setAiTurnsCount] = useState(0);

  const messagesEndRef = useRef(null);
  const abortControllerRef = useRef(null);

  // Reset AI conversation context when switching accounts so previous user context does not leak
  useEffect(() => {
    const nextUserKey = `${currentUserId}:${currentUserFirstName}`;
    if (prevUserKeyRef.current === nextUserKey) return;
    prevUserKeyRef.current = nextUserKey;

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsLoading(false);
    setAiModelUsed(null);
    setInputQuery('');
    setMessages([
      {
        id: 'welcome_reset',
        sender: 'ai',
        text: `👋 **Hello! I'm AURA AI**, your Socratic pair-programming assistant.\n\nI analyze your code, explain compiler errors, and give you conceptual hints **without spoiling full answers**.\n\nAsk me anything, explore the **Hint Ladder**, or try **AI Voice Dialogue**!`,
        timestamp: new Date().toISOString()
      }
    ]);
  }, [currentUserId, currentUserFirstName]);

  // Auto-scroll on new messages or streaming chunks
  useEffect(() => {
    if (subTab === 'chat') {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isLoading, subTab]);

  // Extract compiler error if any exists from executionState
  const getErrorMessage = () => {
    if (!executionState) return '';
    if (executionState.compilerOutput) return executionState.compilerOutput;
    if (executionState.error) return executionState.error;
    if (executionState.results?.testResults) {
      const failed = executionState.results.testResults.find(
        (t) => t.status === 'ERROR' || t.status === 'WRONG_ANSWER' || t.errorMessage
      );
      if (failed?.errorMessage) return failed.errorMessage;
    }
    return '';
  };

  const handleCopyMessage = (text, id) => {
    navigator.clipboard.writeText(text);
    setCopiedMsgId(id);
    setTimeout(() => setCopiedMsgId(null), 2000);
  };

  const handleStopGenerating = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
  };

  // Real SSE Streaming Chat Handler via POST /api/aura/talk-ai/stream
  const handleSend = async (queryText) => {
    const textToSend = (queryText || inputQuery).trim();
    if (!textToSend || isLoading) return;

    const userMessage = {
      id: `usr_${Date.now()}`,
      sender: 'user',
      text: textToSend,
      timestamp: new Date().toISOString()
    };

    const updatedMessages = [...messages, userMessage];
    setMessages(updatedMessages);
    setInputQuery('');

    // Setup streaming placeholder
    const aiMessageId = `ai_${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      {
        id: aiMessageId,
        sender: 'ai',
        text: '',
        isStreaming: true,
        timestamp: new Date().toISOString()
      }
    ]);

    const errorMsg = includeError ? getErrorMessage() : '';
    const codePayload = includeCode ? code : '';

    // Build multi-turn history payload
    const formattedHistory = updatedMessages
      .filter((m) => m.id !== 'welcome' && m.id !== 'welcome_reset' && m.text)
      .map((m) => ({
        sender: m.sender,
        text: m.text
      }));

    const abortController = new AbortController();
    abortControllerRef.current = abortController;
    setIsLoading(true);

    // Track AI Turn count
    setAiTurnsCount((prev) => {
      const nextTurns = prev + 1;
      if (typeof onAiTurnUsed === 'function') {
        onAiTurnUsed(nextTurns);
      }
      return nextTurns;
    });

    try {
      const res = await fetch('/api/aura/talk-ai/stream', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          problemSlug: problemSlug || 'two-sum',
          language: language || 'JAVA',
          code: codePayload,
          errorMessage: errorMsg,
          userQuery: textToSend,
          history: formattedHistory,
          userId: currentUserId,
          userName: currentUserFirstName
        }),
        signal: abortController.signal
      });

      if (!res.ok) {
        throw new Error(`AI Streaming request failed with HTTP ${res.status}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let streamText = '';
      let providerInfo = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop(); // Retain remainder

        let currentEvent = 'token';
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          if (trimmed.startsWith('event:')) {
            currentEvent = trimmed.replace('event:', '').trim();
          } else if (trimmed.startsWith('data:')) {
            const dataStr = trimmed.replace('data:', '').trim();
            try {
              const parsed = JSON.parse(dataStr);
              if (currentEvent === 'meta') {
                providerInfo = parsed;
                if (parsed.modelUsed) {
                  setAiModelUsed(parsed.modelUsed);
                }
              } else if (currentEvent === 'token' && parsed.text) {
                streamText += parsed.text;
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === aiMessageId ? { ...m, text: streamText } : m
                  )
                );
              } else if (currentEvent === 'done') {
                if (parsed.fullText && !streamText) {
                  streamText = parsed.fullText;
                }
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === aiMessageId
                      ? {
                          ...m,
                          text: streamText,
                          isStreaming: false,
                          modelUsed: parsed.modelUsed || providerInfo?.modelUsed
                        }
                      : m
                  )
                );
              } else if (currentEvent === 'error') {
                throw new Error(parsed.error || 'AI generation encountered an error.');
              }
            } catch (jsonErr) {
              // Non-fatal parse boundary
            }
          }
        }
      }

      // Mark streaming complete
      setMessages((prev) =>
        prev.map((m) =>
          m.id === aiMessageId ? { ...m, isStreaming: false } : m
        )
      );
    } catch (err) {
      if (err.name === 'AbortError') {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === aiMessageId
              ? {
                  ...m,
                  isStreaming: false,
                  text: (m.text || '') + '\n\n*(Generation stopped by user)*'
                }
              : m
          )
        );
      } else {
        setMessages((prev) => [
          ...prev.filter((m) => m.id !== aiMessageId),
          {
            id: `err_${Date.now()}`,
            sender: 'ai',
            isError: true,
            lastUserQuery: textToSend,
            text: `⚠️ **AI Service Error:** ${err.message || 'Could not connect to Socratic streaming service.'}`,
            timestamp: new Date().toISOString()
          }
        ]);
      }
    } finally {
      setIsLoading(false);
      abortControllerRef.current = null;
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const currentError = getErrorMessage();
  const codeLinesCount = code ? code.split('\n').length : 0;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        backgroundColor: 'var(--bg-secondary)',
        overflow: 'hidden',
        position: 'relative'
      }}
    >
      {/* Sub-Navigation Tabs: Chat | Hints | Voice */}
      <div
        style={{
          display: 'flex',
          backgroundColor: 'var(--bg-tertiary)',
          borderBottom: '1px solid var(--border-color)',
          padding: '6px 12px',
          gap: '6px'
        }}
      >
        <button
          onClick={() => setSubTab('chat')}
          style={{
            flex: 1,
            padding: '6px 10px',
            borderRadius: '6px',
            border: 'none',
            backgroundColor: subTab === 'chat' ? 'var(--accent-color)' : 'transparent',
            color: subTab === 'chat' ? '#ffffff' : 'var(--text-secondary)',
            fontSize: '0.76rem',
            fontWeight: subTab === 'chat' ? 700 : 500,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            boxShadow: subTab === 'chat' ? '0 2px 6px rgba(99, 102, 241, 0.3)' : 'none',
            transition: 'all 0.15s ease'
          }}
        >
          <span>💬</span>
          <span>Chat</span>
        </button>

        <button
          onClick={() => setSubTab('hints')}
          style={{
            flex: 1,
            padding: '6px 10px',
            borderRadius: '6px',
            border: 'none',
            backgroundColor: subTab === 'hints' ? 'var(--accent-color)' : 'transparent',
            color: subTab === 'hints' ? '#ffffff' : 'var(--text-secondary)',
            fontSize: '0.76rem',
            fontWeight: subTab === 'hints' ? 700 : 500,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            boxShadow: subTab === 'hints' ? '0 2px 6px rgba(99, 102, 241, 0.3)' : 'none',
            transition: 'all 0.15s ease'
          }}
        >
          <span>🪜</span>
          <span>Hint Ladder</span>
        </button>

        <button
          onClick={() => setSubTab('voice')}
          style={{
            flex: 1,
            padding: '6px 10px',
            borderRadius: '6px',
            border: 'none',
            backgroundColor: subTab === 'voice' ? 'var(--accent-color)' : 'transparent',
            color: subTab === 'voice' ? '#ffffff' : 'var(--text-secondary)',
            fontSize: '0.76rem',
            fontWeight: subTab === 'voice' ? 700 : 500,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            boxShadow: subTab === 'voice' ? '0 2px 6px rgba(99, 102, 241, 0.3)' : 'none',
            transition: 'all 0.15s ease'
          }}
        >
          <span>🎙️</span>
          <span>Voice</span>
        </button>
      </div>

      {/* ========================================================================= */}
      {/* SUB-VIEW 1: SOCRATIC CHAT FEED */}
      {/* ========================================================================= */}
      <div
        style={{
          display: subTab === 'chat' ? 'flex' : 'none',
          flexDirection: 'column',
          flex: 1,
          minHeight: 0,
          overflow: 'hidden'
        }}
      >
        {/* Context Selection Toolbar */}
        <div
          style={{
            padding: '8px 14px',
            backgroundColor: 'var(--bg-tertiary)',
            borderBottom: '1px solid var(--border-color)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            flexWrap: 'wrap'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            {/* Include Code Chip */}
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '0.75rem',
                fontWeight: 600,
                color: includeCode ? 'var(--text-primary)' : 'var(--text-muted)',
                cursor: 'pointer',
                userSelect: 'none'
              }}
            >
              <input
                type="checkbox"
                checked={includeCode}
                onChange={(e) => setIncludeCode(e.target.checked)}
                style={{ accentColor: 'var(--accent-color)' }}
              />
              <span>Include Code</span>
              <span
                style={{
                  fontSize: '0.68rem',
                  padding: '1px 5px',
                  borderRadius: '4px',
                  backgroundColor: 'rgba(255, 255, 255, 0.08)',
                  color: 'var(--text-secondary)'
                }}
              >
                {language} ({codeLinesCount} lines)
              </span>
            </label>

            {/* Include Console Error Chip */}
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '0.75rem',
                fontWeight: 600,
                color: includeError ? 'var(--text-primary)' : 'var(--text-muted)',
                cursor: 'pointer',
                userSelect: 'none'
              }}
            >
              <input
                type="checkbox"
                checked={includeError}
                onChange={(e) => setIncludeError(e.target.checked)}
                style={{ accentColor: 'var(--accent-color)' }}
              />
              <span>Include Console Error</span>
              {currentError && (
                <span
                  style={{
                    fontSize: '0.65rem',
                    padding: '1px 5px',
                    borderRadius: '4px',
                    backgroundColor: 'var(--badge-error-bg)',
                    color: 'var(--badge-error-text)',
                    fontWeight: 700
                  }}
                >
                  Error Detected
                </span>
              )}
            </label>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {/* Active AI Status Badge */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '3px 10px',
                borderRadius: '12px',
                backgroundColor: 'rgba(34, 197, 94, 0.12)',
                border: '1px solid rgba(34, 197, 94, 0.3)',
                color: '#4ade80',
                fontSize: '0.72rem',
                fontWeight: 600
              }}
            >
              <span>🟢 {aiModelUsed || 'Socratic AI Active'}</span>
            </div>

            <button
              onClick={() =>
                setMessages([
                  {
                    id: 'welcome_reset',
                    sender: 'ai',
                    text: '🧹 Conversation cleared! Ask me anything regarding your solution or problem approach.',
                    timestamp: new Date().toISOString()
                  }
                ])
              }
              title="Clear Conversation"
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--text-muted)',
                fontSize: '0.72rem',
                cursor: 'pointer',
                padding: '2px 6px',
                borderRadius: '4px'
              }}
            >
              Clear
            </button>
          </div>
        </div>

        {/* Chat Messages Feed */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '14px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px'
          }}
        >
          {messages.map((msg) => {
            const isUser = msg.sender === 'user';
            const isCopied = copiedMsgId === msg.id;

            return (
              <div
                key={msg.id}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: isUser ? 'flex-end' : 'flex-start'
                }}
              >
                <div
                  style={{
                    maxWidth: '92%',
                    backgroundColor: isUser ? 'var(--accent-light)' : 'var(--bg-tertiary)',
                    border: isUser ? '1px solid var(--accent-color)' : '1px solid var(--border-color)',
                    borderRadius: isUser ? '14px 14px 2px 14px' : '14px 14px 14px 2px',
                    padding: '12px 14px',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
                    position: 'relative'
                  }}
                >
                  {/* Message Header */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                      marginBottom: '6px',
                      fontSize: '0.72rem'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontWeight: 700, color: isUser ? 'var(--accent-color)' : 'var(--text-primary)' }}>
                        {isUser ? 'You' : '🤖 AURA Socratic AI'}
                      </span>
                      <span style={{ color: 'var(--text-muted)' }}>
                        {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>

                    {/* Copy message button for AI replies */}
                    {!isUser && msg.text && (
                      <button
                        onClick={() => handleCopyMessage(msg.text, msg.id)}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: isCopied ? 'var(--badge-success-text)' : 'var(--text-muted)',
                          fontSize: '0.68rem',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '3px'
                        }}
                      >
                        {isCopied ? '✓ Copied' : '📋 Copy'}
                      </button>
                    )}
                  </div>

                  {/* Content */}
                  {isUser ? (
                    <div style={{ fontSize: '0.85rem', color: 'var(--text-primary)', whiteSpace: 'pre-wrap' }}>
                      {msg.text}
                    </div>
                  ) : (
                    <div>
                      <MarkdownContent content={msg.text} />
                      {/* Streaming Blinking Cursor */}
                      {msg.isStreaming && (
                        <span
                          style={{
                            display: 'inline-block',
                            width: '6px',
                            height: '14px',
                            backgroundColor: 'var(--accent-color)',
                            marginLeft: '4px',
                            verticalAlign: 'text-bottom',
                            animation: 'aura-pulse 0.8s infinite'
                          }}
                        />
                      )}
                    </div>
                  )}

                  {/* Retry Button on Error */}
                  {msg.isError && msg.lastUserQuery && (
                    <div style={{ marginTop: '8px' }}>
                      <button
                        onClick={() => handleSend(msg.lastUserQuery)}
                        style={{
                          padding: '4px 10px',
                          borderRadius: '6px',
                          backgroundColor: 'var(--badge-error-bg)',
                          border: '1px solid var(--badge-error-border)',
                          color: 'var(--badge-error-text)',
                          fontSize: '0.72rem',
                          fontWeight: 600,
                          cursor: 'pointer'
                        }}
                      >
                        🔄 Retry Prompt
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          <div ref={messagesEndRef} />
        </div>

        {/* Suggested Quick Prompts */}
        <div
          style={{
            padding: '8px 12px',
            display: 'flex',
            gap: '6px',
            overflowX: 'auto',
            backgroundColor: 'var(--bg-secondary)',
            borderTop: '1px solid var(--border-color)'
          }}
        >
          <button
            onClick={() => handleSend('Can you explain the optimal time complexity approach for this problem?')}
            disabled={isLoading}
            style={{
              padding: '5px 12px',
              backgroundColor: 'var(--bg-tertiary)',
              border: '1px solid var(--border-color)',
              borderRadius: '20px',
              color: 'var(--text-secondary)',
              fontSize: '0.72rem',
              fontWeight: 500,
              whiteSpace: 'nowrap',
              cursor: isLoading ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px'
            }}
          >
            💡 Time Complexity
          </button>
          <button
            onClick={() => handleSend('Can you give me a Socratic hint without revealing the entire code?')}
            disabled={isLoading}
            style={{
              padding: '5px 12px',
              backgroundColor: 'var(--bg-tertiary)',
              border: '1px solid var(--border-color)',
              borderRadius: '20px',
              color: 'var(--text-secondary)',
              fontSize: '0.72rem',
              fontWeight: 500,
              whiteSpace: 'nowrap',
              cursor: isLoading ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px'
            }}
          >
            🔍 Socratic Hint
          </button>
          {currentError && (
            <button
              onClick={() => handleSend('Why am I receiving this error and where should I check?')}
              disabled={isLoading}
              style={{
                padding: '5px 12px',
                backgroundColor: 'var(--badge-error-bg)',
                border: '1px solid var(--badge-error-border)',
                borderRadius: '20px',
                color: 'var(--badge-error-text)',
                fontSize: '0.72rem',
                whiteSpace: 'nowrap',
                cursor: isLoading ? 'not-allowed' : 'pointer',
                fontWeight: 600
              }}
            >
              🐛 Debug Error
            </button>
          )}
        </div>

        {/* Input Area */}
        <div
          style={{
            padding: '10px 12px',
            backgroundColor: 'var(--bg-tertiary)',
            borderTop: '1px solid var(--border-color)',
            display: 'flex',
            gap: '8px',
            alignItems: 'center'
          }}
        >
          <textarea
            rows={1}
            value={inputQuery}
            onChange={(e) => setInputQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask AURA AI a question about your code..."
            disabled={isLoading}
            style={{
              flex: 1,
              backgroundColor: 'var(--bg-secondary)',
              border: '1px solid var(--border-color)',
              borderRadius: '10px',
              padding: '9px 12px',
              fontSize: '0.84rem',
              color: 'var(--text-primary)',
              outline: 'none',
              resize: 'none',
              fontFamily: 'inherit',
              lineHeight: 1.4,
              maxHeight: '80px'
            }}
            onFocus={(e) => {
              e.currentTarget.style.borderColor = 'var(--accent-color)';
              e.currentTarget.style.boxShadow = '0 0 0 2px rgba(99, 102, 241, 0.15)';
            }}
            onBlur={(e) => {
              e.currentTarget.style.borderColor = 'var(--border-color)';
              e.currentTarget.style.boxShadow = 'none';
            }}
          />

          {isLoading ? (
            <button
              onClick={handleStopGenerating}
              title="Stop generating AI response"
              style={{
                padding: '0 14px',
                height: '38px',
                backgroundColor: 'rgba(239, 68, 68, 0.15)',
                color: '#ef4444',
                border: '1px solid rgba(239, 68, 68, 0.35)',
                borderRadius: '10px',
                fontSize: '0.8rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                transition: 'all 0.15s ease'
              }}
            >
              <span>⏹</span>
              <span>Stop</span>
            </button>
          ) : (
            <button
              onClick={() => handleSend()}
              disabled={!inputQuery.trim()}
              style={{
                padding: '0 16px',
                height: '38px',
                backgroundColor: 'var(--accent-color)',
                color: '#fff',
                border: 'none',
                borderRadius: '10px',
                fontSize: '0.82rem',
                fontWeight: 700,
                cursor: !inputQuery.trim() ? 'not-allowed' : 'pointer',
                opacity: !inputQuery.trim() ? 0.5 : 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                boxShadow: '0 2px 10px rgba(99, 102, 241, 0.35)',
                transition: 'all 0.15s ease'
              }}
            >
              <span>Send</span>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <line x1="22" y1="2" x2="11" y2="13"/>
                <polygon points="22 2 15 22 11 13 2 9 22 2"/>
              </svg>
            </button>
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* SUB-VIEW 2: FIVE-TIER HINT LADDER */}
      {/* ========================================================================= */}
      <div
        style={{
          display: subTab === 'hints' ? 'flex' : 'none',
          flexDirection: 'column',
          flex: 1,
          minHeight: 0,
          overflow: 'hidden'
        }}
      >
        <HintLadder
          problemSlug={problemSlug}
          language={language}
          code={code}
        />
      </div>

      {/* ========================================================================= */}
      {/* SUB-VIEW 3: ANIMATED AI VOICE DIALOGUE */}
      {/* ========================================================================= */}
      <div
        style={{
          display: subTab === 'voice' ? 'flex' : 'none',
          flexDirection: 'column',
          flex: 1,
          minHeight: 0,
          overflow: 'hidden'
        }}
      >
        <AiVoicePane
          problemSlug={problemSlug}
          language={language}
          code={code}
          executionState={executionState}
        />
      </div>
    </div>
  );
}
