import React, { useState, useEffect } from 'react';

export default function CollaborativeScratchpad({
  sessionId,
  currentUserId,
  socketHook,
  friendName = 'Friend'
}) {
  const [variables, setVariables] = useState([
    { id: 1, name: 'left', value: '0' },
    { id: 2, name: 'right', value: '4' },
    { id: 3, name: 'target', value: '9' }
  ]);
  const [newVarName, setNewVarName] = useState('');
  const [newVarValue, setNewVarValue] = useState('');
  const [notes, setNotes] = useState('Dry-run logic:\n1. Initialize left and right pointers.\n2. Check sum of elements.');
  const [lastSyncUser, setLastSyncUser] = useState(null);

  const { sendScratchpadDraw, onScratchpadReceived } = socketHook || {};

  // Listen for real-time scratchpad updates from friend
  useEffect(() => {
    if (!onScratchpadReceived) return;
    const unsub = onScratchpadReceived((data) => {
      if (data.senderId !== currentUserId) {
        setLastSyncUser(data.senderName || friendName);
        if (data.variablesData) setVariables(data.variablesData);
        if (data.drawingData?.notes !== undefined) setNotes(data.drawingData.notes);
        setTimeout(() => setLastSyncUser(null), 3000);
      }
    });
    return () => {
      if (typeof unsub === 'function') unsub();
    };
  }, [onScratchpadReceived, currentUserId, friendName]);

  const handleAddVariable = (e) => {
    e.preventDefault();
    if (!newVarName.trim()) return;
    const updated = [
      ...variables,
      { id: Date.now(), name: newVarName.trim(), value: newVarValue.trim() || '0' }
    ];
    setVariables(updated);
    setNewVarName('');
    setNewVarValue('');
    if (sendScratchpadDraw && sessionId) {
      sendScratchpadDraw(sessionId, 'var_add', { notes }, updated);
    }
  };

  const handleUpdateVarValue = (id, val) => {
    const updated = variables.map((v) => (v.id === id ? { ...v, value: val } : v));
    setVariables(updated);
    if (sendScratchpadDraw && sessionId) {
      sendScratchpadDraw(sessionId, 'var_update', { notes }, updated);
    }
  };

  const handleDeleteVar = (id) => {
    const updated = variables.filter((v) => v.id !== id);
    setVariables(updated);
    if (sendScratchpadDraw && sessionId) {
      sendScratchpadDraw(sessionId, 'var_delete', { notes }, updated);
    }
  };

  const handleNotesChange = (e) => {
    const val = e.target.value;
    setNotes(val);
    if (sendScratchpadDraw && sessionId) {
      sendScratchpadDraw(sessionId, 'notes_update', { notes: val }, variables);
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
        padding: '14px',
        gap: '14px',
        overflowY: 'auto'
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <h4 style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            Real-Time Dry-Run Board
          </h4>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
            Trace variables & algorithm state live with {friendName}
          </span>
        </div>
        {lastSyncUser && (
          <span
            style={{
              fontSize: '0.68rem',
              padding: '2px 8px',
              backgroundColor: 'var(--accent-light)',
              color: 'var(--accent-color)',
              borderRadius: '10px',
              fontWeight: 600
            }}
          >
            ● Synced by {lastSyncUser}
          </span>
        )}
      </div>

      {/* Variable Tracking Table */}
      <div
        style={{
          backgroundColor: 'var(--bg-tertiary)',
          border: '1px solid var(--border-color)',
          borderRadius: '8px',
          padding: '10px'
        }}
      >
        <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '8px' }}>
          Live Variable State
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {variables.map((v) => (
            <div
              key={v.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                backgroundColor: 'var(--bg-secondary)',
                padding: '6px 8px',
                borderRadius: '6px',
                border: '1px solid var(--border-color)'
              }}
            >
              <span style={{ fontFamily: 'monospace', fontSize: '0.8rem', fontWeight: 700, color: 'var(--accent-color)', width: '70px' }}>
                {v.name}
              </span>
              <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>=</span>
              <input
                type="text"
                value={v.value}
                onChange={(e) => handleUpdateVarValue(v.id, e.target.value)}
                style={{
                  flex: 1,
                  backgroundColor: 'transparent',
                  border: 'none',
                  outline: 'none',
                  fontSize: '0.8rem',
                  fontFamily: 'monospace',
                  color: 'var(--text-primary)'
                }}
              />
              <button
                onClick={() => handleDeleteVar(v.id)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  fontSize: '0.75rem'
                }}
              >
                ✕
              </button>
            </div>
          ))}
        </div>

        {/* Add Variable Form */}
        <form onSubmit={handleAddVariable} style={{ display: 'flex', gap: '6px', marginTop: '10px' }}>
          <input
            type="text"
            placeholder="Var Name"
            value={newVarName}
            onChange={(e) => setNewVarName(e.target.value)}
            style={{
              width: '80px',
              backgroundColor: 'var(--bg-secondary)',
              border: '1px solid var(--border-color)',
              borderRadius: '4px',
              padding: '4px 6px',
              fontSize: '0.75rem',
              color: 'var(--text-primary)',
              outline: 'none'
            }}
          />
          <input
            type="text"
            placeholder="Value"
            value={newVarValue}
            onChange={(e) => setNewVarValue(e.target.value)}
            style={{
              flex: 1,
              backgroundColor: 'var(--bg-secondary)',
              border: '1px solid var(--border-color)',
              borderRadius: '4px',
              padding: '4px 6px',
              fontSize: '0.75rem',
              color: 'var(--text-primary)',
              outline: 'none'
            }}
          />
          <button
            type="submit"
            disabled={!newVarName.trim()}
            style={{
              padding: '4px 10px',
              backgroundColor: 'var(--accent-color)',
              color: '#fff',
              border: 'none',
              borderRadius: '4px',
              fontSize: '0.75rem',
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            Add
          </button>
        </form>
      </div>

      {/* Shared Logic Notes & Scratchpad */}
      <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: '140px' }}>
        <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
          Shared Logic & Pointer Notes
        </div>
        <textarea
          value={notes}
          onChange={handleNotesChange}
          placeholder="Type algorithm logic, pointers, or dry-run steps here..."
          style={{
            flex: 1,
            backgroundColor: 'var(--bg-tertiary)',
            border: '1px solid var(--border-color)',
            borderRadius: '8px',
            padding: '10px',
            fontSize: '0.8rem',
            fontFamily: "'Fira Code', monospace",
            color: 'var(--text-primary)',
            outline: 'none',
            resize: 'none',
            lineHeight: 1.45
          }}
        />
      </div>
    </div>
  );
}
