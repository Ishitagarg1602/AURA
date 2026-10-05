import React, { useState, useRef, useEffect } from 'react';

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
  executionState
}) {
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      sender: 'ai',
      text: `👋 **Hello! I'm AURA AI**, your Socratic pair-programming assistant powered by **Google Gemini 1.5 Flash**.\n\nI analyze your code, explain compiler errors, and give you conceptual hints **without spoiling full answers**.\n\nAsk me anything, or pick one of the quick suggestions below!`,
      timestamp: new Date().toISOString()
    }
  ]);

  const [inputQuery, setInputQuery] = useState('');
  const [includeCode, setIncludeCode] = useState(true);
  const [includeError, setIncludeError] = useState(true);
  const [isLoading, setIsLoading] = useState(false);

  // Gemini API Key State
  const [hasApiKey, setHasApiKey] = useState(false);
  const [keyPreview, setKeyPreview] = useState('');
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [isSavingKey, setIsSavingKey] = useState(false);
  const [keySaveMessage, setKeySaveMessage] = useState(null);

  const messagesEndRef = useRef(null);

  // Check Gemini API Key status on load
  const checkKeyStatus = async () => {
    try {
      const res = await fetch('/api/aura/ai-key-status');
      const data = await res.json();
      if (data.success) {
        setHasApiKey(data.hasApiKey);
        setKeyPreview(data.keyPreview || '');
      }
    } catch (err) {
      console.warn('[AI Pane] Failed to check key status:', err);
    }
  };

  useEffect(() => {
    checkKeyStatus();
  }, []);

  // Auto-scroll on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  // Save API Key handler
  const handleSaveApiKey = async (e) => {
    if (e) e.preventDefault();
    if (!apiKeyInput.trim()) return;

    setIsSavingKey(true);
    setKeySaveMessage(null);

    try {
      const res = await fetch('/api/aura/ai-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: apiKeyInput.trim() })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save Gemini API key');
      }

      setHasApiKey(true);
      setKeySaveMessage({ type: 'success', text: '✅ Gemini API Key activated successfully!' });
      setApiKeyInput('');
      await checkKeyStatus();
      setTimeout(() => {
        setShowKeyModal(false);
        setKeySaveMessage(null);
      }, 1500);
    } catch (err) {
      setKeySaveMessage({ type: 'error', text: `⚠️ ${err.message}` });
    } finally {
      setIsSavingKey(false);
    }
  };

  // Extract compiler error if any exists from executionState
  const getErrorMessage = () => {
    if (!executionState) return '';
    if (executionState.error) return executionState.error;
    if (executionState.results?.testResults) {
      const failed = executionState.results.testResults.find(
        (t) => t.status === 'ERROR' || t.status === 'WRONG_ANSWER' || t.errorMessage
      );
      if (failed?.errorMessage) return failed.errorMessage;
    }
    return '';
  };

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
    setIsLoading(true);

    const errorMsg = includeError ? getErrorMessage() : '';
    const codePayload = includeCode ? code : '';

    // Build multi-turn history payload
    const formattedHistory = updatedMessages
      .filter((m) => m.id !== 'welcome' && m.id !== 'welcome_reset' && m.text)
      .map((m) => ({
        sender: m.sender,
        text: m.text
      }));

    try {
      const res = await fetch('/api/aura/talk-ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          problemSlug: problemSlug || 'two-sum',
          language: language || 'JAVA',
          code: codePayload,
          errorMessage: errorMsg,
          userQuery: textToSend,
          history: formattedHistory
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to receive AI guidance.');
      }

      const aiMessage = {
        id: `ai_${Date.now()}`,
        sender: 'ai',
        text: data.replyText,
        modelUsed: data.modelUsed,
        timestamp: data.timestamp || new Date().toISOString()
      };

      setMessages((prev) => [...prev, aiMessage]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          sender: 'ai',
          text: `⚠️ **Error:** ${err.message || 'Could not connect to Socratic AI service. Please verify your backend server.'}`,
          timestamp: new Date().toISOString()
        }
      ]);
    } finally {
      setIsLoading(false);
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
          {/* API Key Status & Config Button */}
          <button
            onClick={() => setShowKeyModal(true)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '3px 8px',
              borderRadius: '6px',
              backgroundColor: hasApiKey ? 'rgba(34, 197, 94, 0.12)' : 'rgba(234, 179, 8, 0.12)',
              border: `1px solid ${hasApiKey ? 'rgba(34, 197, 94, 0.3)' : 'rgba(234, 179, 8, 0.3)'}`,
              color: hasApiKey ? '#4ade80' : '#fde047',
              fontSize: '0.72rem',
              fontWeight: 600,
              cursor: 'pointer'
            }}
            title="Configure Gemini API Key"
          >
            <span>{hasApiKey ? '🟢 Gemini API Active' : '🔑 Set Gemini API Key'}</span>
            {keyPreview && <span style={{ opacity: 0.7, fontSize: '0.68rem' }}>({keyPreview})</span>}
          </button>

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

      {/* API Key Modal Dialog */}
      {showKeyModal && (
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.75)',
            backdropFilter: 'blur(4px)',
            zIndex: 100,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px'
          }}
        >
          <div
            style={{
              backgroundColor: 'var(--bg-tertiary)',
              border: '1px solid var(--border-color)',
              borderRadius: '12px',
              width: '100%',
              maxWidth: '440px',
              padding: '20px',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.5)'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span>🔑</span> Configure Google Gemini API Key
              </h3>
              <button
                onClick={() => setShowKeyModal(false)}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '1.1rem' }}
              >
                ✕
              </button>
            </div>

            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.4, marginBottom: '14px' }}>
              Enter your Google Gemini API key to enable high-speed multi-turn Socratic pair programming with <strong>Gemini 1.5 Flash</strong>.
            </p>

            <form onSubmit={handleSaveApiKey}>
              <div style={{ marginBottom: '14px' }}>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px' }}>
                  Gemini API Key (AI Studio)
                </label>
                <input
                  type="password"
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder="AIzaSy..."
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    borderRadius: '6px',
                    border: '1px solid var(--border-color)',
                    backgroundColor: 'var(--bg-secondary)',
                    color: 'var(--text-primary)',
                    fontSize: '0.85rem',
                    outline: 'none',
                    boxSizing: 'border-box'
                  }}
                />
                <div style={{ marginTop: '6px', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  Don't have a key? <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent-color)' }}>Get a free Gemini API key here</a>.
                </div>
              </div>

              {keySaveMessage && (
                <div
                  style={{
                    padding: '8px 12px',
                    borderRadius: '6px',
                    fontSize: '0.78rem',
                    marginBottom: '14px',
                    backgroundColor: keySaveMessage.type === 'success' ? 'rgba(34, 197, 94, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                    color: keySaveMessage.type === 'success' ? '#4ade80' : '#f87171',
                    border: `1px solid ${keySaveMessage.type === 'success' ? 'rgba(34, 197, 94, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`
                  }}
                >
                  {keySaveMessage.text}
                </div>
              )}

              <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  onClick={() => setShowKeyModal(false)}
                  style={{
                    padding: '8px 14px',
                    borderRadius: '6px',
                    border: '1px solid var(--border-color)',
                    backgroundColor: 'transparent',
                    color: 'var(--text-secondary)',
                    fontSize: '0.8rem',
                    cursor: 'pointer'
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingKey || !apiKeyInput.trim()}
                  style={{
                    padding: '8px 16px',
                    borderRadius: '6px',
                    border: 'none',
                    backgroundColor: 'var(--accent-color)',
                    color: '#fff',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    cursor: isSavingKey || !apiKeyInput.trim() ? 'not-allowed' : 'pointer',
                    opacity: isSavingKey || !apiKeyInput.trim() ? 0.6 : 1
                  }}
                >
                  {isSavingKey ? 'Saving...' : 'Save & Activate'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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
                  boxShadow: '0 2px 8px rgba(0,0,0,0.15)'
                }}
              >
                {/* Header */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    marginBottom: '6px',
                    fontSize: '0.72rem'
                  }}
                >
                  <span style={{ fontWeight: 700, color: isUser ? 'var(--accent-color)' : 'var(--text-primary)' }}>
                    {isUser ? 'You' : '🤖 AURA Socratic AI'}
                  </span>
                  <span style={{ color: 'var(--text-muted)' }}>
                    {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>

                {/* Content */}
                {isUser ? (
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-primary)', whiteSpace: 'pre-wrap' }}>
                    {msg.text}
                  </div>
                ) : (
                  <MarkdownContent content={msg.text} />
                )}
              </div>
            </div>
          );
        })}

        {/* Loading Indicator */}
        {isLoading && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 12px' }}>
            <div
              style={{
                width: '8px',
                height: '8px',
                borderRadius: '50%',
                backgroundColor: 'var(--accent-color)',
                animation: 'aura-pulse 1s infinite'
              }}
            />
            <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontStyle: 'italic' }}>
              AURA AI is formulating Socratic hints...
            </span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Suggested Quick Prompts */}
      <div
        style={{
          padding: '6px 12px',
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
            padding: '4px 10px',
            backgroundColor: 'var(--bg-tertiary)',
            border: '1px solid var(--border-color)',
            borderRadius: '16px',
            color: 'var(--text-secondary)',
            fontSize: '0.72rem',
            whiteSpace: 'nowrap',
            cursor: 'pointer'
          }}
        >
          💡 Time Complexity
        </button>
        <button
          onClick={() => handleSend('Can you give me a Socratic hint without revealing the entire code?')}
          disabled={isLoading}
          style={{
            padding: '4px 10px',
            backgroundColor: 'var(--bg-tertiary)',
            border: '1px solid var(--border-color)',
            borderRadius: '16px',
            color: 'var(--text-secondary)',
            fontSize: '0.72rem',
            whiteSpace: 'nowrap',
            cursor: 'pointer'
          }}
        >
          🔍 Socratic Hint
        </button>
        {currentError && (
          <button
            onClick={() => handleSend('Why am I receiving this error and where should I check?')}
            disabled={isLoading}
            style={{
              padding: '4px 10px',
              backgroundColor: 'var(--badge-error-bg)',
              border: '1px solid var(--badge-error-border)',
              borderRadius: '16px',
              color: 'var(--badge-error-text)',
              fontSize: '0.72rem',
              whiteSpace: 'nowrap',
              cursor: 'pointer',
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
          padding: '12px 14px',
          backgroundColor: 'var(--bg-tertiary)',
          borderTop: '1px solid var(--border-color)',
          display: 'flex',
          gap: '10px',
          alignItems: 'flex-end'
        }}
      >
        <textarea
          rows={2}
          value={inputQuery}
          onChange={(e) => setInputQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask AURA AI a question about your code (Enter to send)..."
          style={{
            flex: 1,
            backgroundColor: 'var(--bg-secondary)',
            border: '1px solid var(--border-color)',
            borderRadius: '8px',
            padding: '8px 12px',
            fontSize: '0.85rem',
            color: 'var(--text-primary)',
            outline: 'none',
            resize: 'none',
            fontFamily: 'inherit'
          }}
        />

        <button
          onClick={() => handleSend()}
          disabled={isLoading || !inputQuery.trim()}
          style={{
            padding: '10px 16px',
            backgroundColor: 'var(--accent-color)',
            color: '#fff',
            border: 'none',
            borderRadius: '8px',
            fontSize: '0.85rem',
            fontWeight: 600,
            cursor: isLoading || !inputQuery.trim() ? 'not-allowed' : 'pointer',
            opacity: isLoading || !inputQuery.trim() ? 0.6 : 1,
            height: '42px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transition: 'all 0.15s ease'
          }}
        >
          Send
        </button>
      </div>
    </div>
  );
}
