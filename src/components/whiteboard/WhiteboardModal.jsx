import React, { useEffect } from 'react';
import CollaborativeWhiteboard from './CollaborativeWhiteboard';

export default function WhiteboardModal({
  isOpen,
  onClose,
  sessionId,
  currentUserId,
  currentUserName,
  friendName,
  socketHook
}) {
  // ESC key listener to close modal
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        width: '100vw',
        height: '100vh',
        backgroundColor: 'rgba(0, 0, 0, 0.75)',
        backdropFilter: 'blur(8px)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px'
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          width: '95vw',
          height: '90vh',
          backgroundColor: 'var(--bg-secondary)',
          borderRadius: '14px',
          border: '1px solid var(--border-color)',
          boxShadow: 'var(--shadow-modal)',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          position: 'relative'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <CollaborativeWhiteboard
          sessionId={sessionId}
          currentUserId={currentUserId}
          currentUserName={currentUserName}
          friendName={friendName}
          socketHook={socketHook}
          isExpanded={true}
          onClose={onClose}
        />
      </div>
    </div>
  );
}
