import React, { useState, useRef, useEffect, useCallback } from 'react';
import HintLadder from './HintLadder';
import AiVoicePane from './AiVoicePane';
import { useAuth, getUserFirstName } from '../../hooks/useAuth';
import { apiUrl } from '../../utils/realtimeConfig';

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
              backgroundColor: 'var(--bg-primary)',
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
                backgroundColor: 'var(--bg-tertiary)',
                borderBottom: '1px solid var(--border-color)',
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
                color: 'var(--text-primary)',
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
              backgroundColor: 'var(--bg-secondary)',
              border: '1px solid var(--border-color)',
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
      text: `**Hello! I'm AURA AI**, your Socratic pair-programming assistant.\n\nI analyze your code, explain compiler errors, and give you conceptual hints **without spoiling full answers**.\n\nAsk me anything, explore the **Hint Ladder**, or try **AI Voice Dialogue**!`,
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
  const [penaltySyncKey, setPenaltySyncKey] = useState(0);
  const [sessionHintPenalty, setSessionHintPenalty] = useState(0);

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
        text: `**Hello! I'm AURA AI**, your Socratic pair-programming assistant.\n\nI analyze your code, explain compiler errors, and give you conceptual hints **without spoiling full answers**.\n\nAsk me anything, explore the **Hint Ladder**, or try **AI Voice Dialogue**!`,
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

    // Track conversational turn locally without penalizing Independence Score (only explicit hints deduct marks)
    setAiTurnsCount((prev) => prev + 1);

    try {
      const res = await fetch(apiUrl('/api/aura/talk-ai/stream'), {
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
              if (currentEvent === 'penalty' && parsed.penalized) {
                setSessionHintPenalty(parsed.totalPenaltyPoints || 0);
                setPenaltySyncKey((k) => k + 1);
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === aiMessageId
                      ? { ...m, penaltyApplied: parsed.pointsDeducted }
                      : m
                  )
                );
              } else if (currentEvent === 'meta') {
                providerInfo = parsed;
                if (parsed.modelUsed) {
                  setAiModelUsed(parsed.modelUsed);
                }
                if (parsed.aiHintPenalty?.penalized) {
                  setSessionHintPenalty(parsed.aiHintPenalty.totalPenaltyPoints || 0);
                  setPenaltySyncKey((k) => k + 1);
                  setMessages((prev) =>
                    prev.map((m) =>
                      m.id === aiMessageId
                        ? { ...m, penaltyApplied: parsed.aiHintPenalty.pointsDeducted }
                        : m
                    )
                  );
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
                          modelUsed: parsed.modelUsed || providerInfo?.modelUsed,
                          penaltyApplied: m.penaltyApplied || (parsed.aiHintPenalty?.penalized ? parsed.aiHintPenalty.pointsDeducted : undefined)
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
        minHeight: 0,
        minWidth: 0,
        backgroundColor: 'var(--bg-secondary)',
        overflow: 'hidden',
        position: 'relative'
      }}
    >
      {/* Sub-Navigation Tabs: Chat | Hint Ladder | Voice */}
      <div
        style={{
          display: 'flex',
          backgroundColor: 'var(--bg-tertiary)',
          borderBottom: '1px solid var(--border-color)',
          padding: '6px 10px',
          gap: '6px',
          flexShrink: 0,
          minWidth: 0
        }}
      >
        <button
          onClick={() => setSubTab('chat')}
          style={{
            flex: 1,
            minWidth: 0,
            padding: '6px 8px',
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
            whiteSpace: 'nowrap',
            boxShadow: subTab === 'chat' ? '0 2px 6px rgba(112, 98, 181, 0.22)' : 'none',
            transition: 'all 0.15s ease'
          }}
        >
          <span>Chat</span>
        </button>

        <button
          onClick={() => setSubTab('hints')}
          style={{
            flex: 1,
            minWidth: 0,
            padding: '6px 8px',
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
            whiteSpace: 'nowrap',
            boxShadow: subTab === 'hints' ? '0 2px 6px rgba(112, 98, 181, 0.22)' : 'none',
            transition: 'all 0.15s ease'
          }}
        >
          <span>Hint Ladder</span>
        </button>

        <button
          onClick={() => setSubTab('voice')}
          style={{
            flex: 1,
            minWidth: 0,
            padding: '6px 8px',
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
            whiteSpace: 'nowrap',
            boxShadow: subTab === 'voice' ? '0 2px 6px rgba(112, 98, 181, 0.22)' : 'none',
            transition: 'all 0.15s ease'
          }}
        >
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
          minWidth: 0,
          overflow: 'hidden'
        }}
      >
        {/* Two-Row Context Configuration Controls */}
        <div
          style={{
            padding: '6px 12px',
            backgroundColor: 'var(--bg-tertiary)',
            borderBottom: '1px solid var(--border-color)',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
            flexShrink: 0,
            minWidth: 0
          }}
        >
          {/* Row 1: Include Code, language/line count, and Include Console Error */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px 12px',
              flexWrap: 'wrap',
              fontSize: '0.73rem',
              minWidth: 0
            }}
          >
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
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
                style={{ accentColor: 'var(--accent-color)', margin: 0 }}
              />
              <span>Include Code</span>
              <span
                style={{
                  fontSize: '0.68rem',
                  padding: '1px 5px',
                  borderRadius: '4px',
                  backgroundColor: 'var(--bg-secondary)',
                  border: '1px solid var(--border-color)',
                  color: 'var(--text-secondary)',
                  fontWeight: 500
                }}
              >
                {language} ({codeLinesCount} lines)
              </span>
            </label>

            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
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
                style={{ accentColor: 'var(--accent-color)', margin: 0 }}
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

          {/* Row 2: Active AI/model status indicator on the left and Clear on the right */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              flexWrap: 'wrap',
              fontSize: '0.72rem',
              minWidth: 0
            }}
          >
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '2px 8px',
                borderRadius: '12px',
                backgroundColor: 'rgba(34, 197, 94, 0.12)',
                border: '1px solid rgba(34, 197, 94, 0.3)',
                color: '#4ade80',
                fontSize: '0.72rem',
                fontWeight: 600,
                minWidth: 0,
                maxWidth: '100%'
              }}
            >
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                🟢 {aiModelUsed || 'Socratic AI Active'}
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {sessionHintPenalty > 0 && (
                <span
                  title="Total Hint + AI Hint Penalty deducted from Independence Score"
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    padding: '2px 7px',
                    borderRadius: '10px',
                    backgroundColor: 'var(--badge-error-bg)',
                    border: '1px solid var(--badge-error-border)',
                    color: 'var(--badge-error-text)'
                  }}
                >
                  Penalty: -{sessionHintPenalty} pts
                </span>
              )}
              <button
                onClick={() =>
                  setMessages([
                    {
                      id: 'welcome_reset',
                      sender: 'ai',
                      text: 'Conversation cleared! Ask me anything regarding your solution or problem approach.',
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
                  fontWeight: 600,
                  cursor: 'pointer',
                  padding: '2px 6px',
                  borderRadius: '4px',
                  flexShrink: 0
                }}
              >
                Clear
              </button>
            </div>
          </div>
        </div>

        {/* Chat Messages Feed */}
        <div
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: 'auto',
            overflowX: 'hidden',
            padding: '12px',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px'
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
                  alignItems: isUser ? 'flex-end' : 'flex-start',
                  minWidth: 0
                }}
              >
                <div
                  style={{
                    maxWidth: '92%',
                    backgroundColor: isUser ? 'var(--accent-light)' : 'var(--bg-tertiary)',
                    border: isUser ? '1px solid var(--accent-color)' : '1px solid var(--border-color)',
                    borderRadius: isUser ? '14px 14px 2px 14px' : '14px 14px 14px 2px',
                    padding: '11px 13px',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
                    position: 'relative',
                    minWidth: 0,
                    overflowWrap: 'anywhere'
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
                        {isUser ? 'You' : 'AURA Socratic AI'}
                      </span>
                      {!isUser && msg.penaltyApplied > 0 && (
                        <span style={{
                          fontSize: '0.64rem',
                          padding: '1px 6px',
                          borderRadius: '10px',
                          backgroundColor: 'var(--badge-error-bg)',
                          border: '1px solid var(--badge-error-border)',
                          color: 'var(--badge-error-text)',
                          fontWeight: 700
                        }}>
                          Hint Penalty -{msg.penaltyApplied} pts
                        </span>
                      )}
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
                          gap: '3px',
                          flexShrink: 0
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
            padding: '7px 12px',
            display: 'flex',
            gap: '6px',
            flexWrap: 'wrap',
            backgroundColor: 'var(--bg-secondary)',
            borderTop: '1px solid var(--border-color)',
            flexShrink: 0,
            minWidth: 0
          }}
        >
          <button
            onClick={() => handleSend('Can you explain the optimal time complexity approach for this problem?')}
            disabled={isLoading}
            style={{
              padding: '5px 11px',
              backgroundColor: 'var(--bg-tertiary)',
              border: '1px solid var(--border-color)',
              borderRadius: '20px',
              color: 'var(--text-secondary)',
              fontSize: '0.72rem',
              fontWeight: 500,
              whiteSpace: 'nowrap',
              cursor: isLoading ? 'not-allowed' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center'
            }}
          >
            Time Complexity
          </button>
          <button
            onClick={() => handleSend('Can you give me a Socratic hint without revealing the entire code?')}
            disabled={isLoading}
            style={{
              padding: '5px 11px',
              backgroundColor: 'var(--bg-tertiary)',
              border: '1px solid var(--border-color)',
              borderRadius: '20px',
              color: 'var(--text-secondary)',
              fontSize: '0.72rem',
              fontWeight: 500,
              whiteSpace: 'nowrap',
              cursor: isLoading ? 'not-allowed' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center'
            }}
          >
            Socratic Hint
          </button>
          {currentError && (
            <button
              onClick={() => handleSend('Why am I receiving this error and where should I check?')}
              disabled={isLoading}
              style={{
                padding: '5px 11px',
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
            padding: '8px 10px',
            backgroundColor: 'var(--bg-tertiary)',
            borderTop: '1px solid var(--border-color)',
            display: 'flex',
            gap: '8px',
            alignItems: 'center',
            flexShrink: 0,
            minWidth: 0
          }}
        >
          <textarea
            rows={1}
            value={inputQuery}
            onChange={(e) => setInputQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask AURA AI..."
            disabled={isLoading}
            style={{
              flex: 1,
              minWidth: 0,
              minHeight: '36px',
              backgroundColor: 'var(--bg-secondary)',
              border: '1px solid var(--border-color)',
              borderRadius: '8px',
              padding: '8px 10px',
              fontSize: '0.82rem',
              color: 'var(--text-primary)',
              outline: 'none',
              resize: 'none',
              fontFamily: 'inherit',
              lineHeight: 1.35,
              maxHeight: '80px',
              overflowY: 'auto',
              overflowX: 'hidden',
              whiteSpace: inputQuery ? 'pre-wrap' : 'nowrap'
            }}
            onFocus={(e) => {
              e.currentTarget.style.borderColor = 'var(--accent-color)';
              e.currentTarget.style.boxShadow = 'var(--focus-ring)';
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
                padding: '0 12px',
                height: '36px',
                backgroundColor: 'rgba(239, 68, 68, 0.15)',
                color: '#ef4444',
                border: '1px solid rgba(239, 68, 68, 0.35)',
                borderRadius: '8px',
                fontSize: '0.78rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '5px',
                flexShrink: 0,
                whiteSpace: 'nowrap',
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
                padding: '0 12px',
                height: '36px',
                backgroundColor: 'var(--accent-color)',
                color: '#fff',
                border: 'none',
                borderRadius: '8px',
                fontSize: '0.8rem',
                fontWeight: 700,
                cursor: !inputQuery.trim() ? 'not-allowed' : 'pointer',
                opacity: !inputQuery.trim() ? 0.5 : 1,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '5px',
                flexShrink: 0,
                whiteSpace: 'nowrap',
                boxShadow: '0 2px 10px rgba(112, 98, 181, 0.25)',
                transition: 'all 0.15s ease'
              }}
            >
              <span>Send</span>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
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
          errorMessage={currentError}
          userId={currentUserId}
          penaltySyncKey={penaltySyncKey}
          onHintUnlocked={(d) => {
            if (typeof d?.totalPenaltyPoints === 'number') setSessionHintPenalty(d.totalPenaltyPoints);
          }}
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
          onPenaltyApplied={(p) => {
            if (typeof p?.totalPenaltyPoints === 'number') setSessionHintPenalty(p.totalPenaltyPoints);
            setPenaltySyncKey((k) => k + 1);
          }}
        />
      </div>
    </div>
  );
}
