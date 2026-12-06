import React, { useRef, useEffect, useState, useCallback } from 'react';

export default function ScreenShareViewer({
  isSharing,
  isReceiving,
  localStream,
  remoteStream,
  remoteFrameData,
  error,
  onStartShare,
  onStopShare,
  targetFriendName = 'Friend'
}) {
  const remoteVideoRef = useRef(null);
  const localVideoRef = useRef(null);
  const containerRef = useRef(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [hasDecodedVideo, setHasDecodedVideo] = useState(false);

  useEffect(() => {
    setHasDecodedVideo(false);
  }, [remoteStream, isReceiving]);

  // Attach remote stream using Callback Ref to ensure immediate binding on mount
  const setRemoteVideoRef = useCallback((node) => {
    remoteVideoRef.current = node;
    if (node && remoteStream) {
      node.srcObject = remoteStream;
      node.play().catch((e) => console.warn('[ScreenShareViewer Remote Play]', e));
    }
  }, [remoteStream]);

  // Attach local stream using Callback Ref
  const setLocalVideoRef = useCallback((node) => {
    localVideoRef.current = node;
    if (node && localStream) {
      node.srcObject = localStream;
      node.play().catch((e) => console.warn('[ScreenShareViewer Local Play]', e));
    }
  }, [localStream]);

  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream;
      remoteVideoRef.current.play().catch((e) => console.warn('[ScreenShareViewer Remote Stream Update]', e));
    }
  }, [remoteStream]);

  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
      localVideoRef.current.play().catch((e) => console.warn('[ScreenShareViewer Local Stream Update]', e));
    }
  }, [localStream]);

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  const hasActiveRemoteWebRTC = remoteStream && remoteStream.getVideoTracks && remoteStream.getVideoTracks().some(t => t.readyState === 'live');

  return (
    <div
      ref={containerRef}
      style={{
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: 'var(--bg-secondary)',
        border: '1px solid var(--border-color)',
        borderRadius: '12px',
        overflow: 'hidden',
        position: 'relative',
        boxShadow: '0 4px 16px rgba(0, 0, 0, 0.25)'
      }}
    >
      {/* Viewer Header / Toolbar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '8px 12px',
          backgroundColor: 'var(--bg-tertiary)',
          borderBottom: '1px solid var(--border-color)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="2" y="3" width="20" height="14" rx="2" ry="2"/>
            <line x1="8" y1="21" x2="16" y2="21"/>
            <line x1="12" y1="17" x2="12" y2="21"/>
          </svg>
          <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            Peer Screen Sharing
          </span>
          {isReceiving && (
            <span
              style={{
                fontSize: '0.68rem',
                padding: '2px 6px',
                backgroundColor: 'var(--badge-success-bg)',
                color: 'var(--badge-success-text)',
                borderRadius: '4px',
                fontWeight: 600
              }}
            >
              ● {targetFriendName}'s Screen Live
            </span>
          )}
          {isSharing && (
            <span
              style={{
                fontSize: '0.68rem',
                padding: '2px 6px',
                backgroundColor: 'var(--badge-warning-bg)',
                color: 'var(--badge-warning-text)',
                borderRadius: '4px',
                fontWeight: 600
              }}
            >
              ● You are Sharing Screen
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          {(isReceiving || isSharing) && (
            <button
              onClick={toggleFullscreen}
              title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
              style={{
                padding: '4px 8px',
                backgroundColor: 'var(--bg-secondary)',
                color: 'var(--text-secondary)',
                border: '1px solid var(--border-color)',
                borderRadius: '6px',
                fontSize: '0.75rem',
                cursor: 'pointer'
              }}
            >
              {isFullscreen ? 'Exit' : 'Fullscreen'}
            </button>
          )}

          {isSharing ? (
            <button
              onClick={onStopShare}
              style={{
                padding: '5px 12px',
                backgroundColor: 'var(--badge-error-bg)',
                color: 'var(--badge-error-text)',
                border: '1px solid var(--badge-error-border)',
                borderRadius: '6px',
                fontSize: '0.78rem',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              Stop Sharing
            </button>
          ) : (
            <button
              onClick={onStartShare}
              style={{
                padding: '5px 12px',
                backgroundColor: 'var(--accent-color)',
                color: '#ffffff',
                border: 'none',
                borderRadius: '6px',
                fontSize: '0.78rem',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              Share My Screen
            </button>
          )}
        </div>
      </div>

      {/* Screen Video Container */}
      <div
        style={{
          position: 'relative',
          backgroundColor: '#000000',
          minHeight: '220px',
          maxHeight: isFullscreen ? '100vh' : '360px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center'
        }}
      >
        {/* Remote Screen Stream */}
        {isReceiving ? (
          <>
            {hasActiveRemoteWebRTC && (
              <video
                ref={setRemoteVideoRef}
                autoPlay
                muted
                playsInline
                onLoadedData={(e) => {
                  if (e.currentTarget.videoWidth > 0) setHasDecodedVideo(true);
                }}
                onPlaying={(e) => {
                  if (e.currentTarget.videoWidth > 0) setHasDecodedVideo(true);
                }}
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'contain',
                  display: hasDecodedVideo ? 'block' : 'none'
                }}
              />
            )}
            {!hasDecodedVideo && remoteFrameData && (
              <img
                src={remoteFrameData}
                alt={`${targetFriendName}'s Live Screen`}
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'contain',
                  display: 'block'
                }}
              />
            )}
            {!hasDecodedVideo && !remoteFrameData && (
              <div
                style={{
                  padding: '24px',
                  textAlign: 'center',
                  color: 'var(--text-secondary)',
                  fontSize: '0.85rem'
                }}
              >
                Connecting to {targetFriendName}'s live screen stream...
              </div>
            )}
          </>
        ) : isSharing ? (
          <div
            style={{
              width: '100%',
              height: '100%',
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              minHeight: '220px'
            }}
          >
            <video
              ref={setLocalVideoRef}
              autoPlay
              muted
              playsInline
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'contain',
                maxHeight: '240px'
              }}
            />
            <div
              style={{
                position: 'absolute',
                bottom: '10px',
                left: '10px',
                padding: '4px 10px',
                backgroundColor: 'rgba(0, 0, 0, 0.75)',
                borderRadius: '6px',
                color: '#fff',
                fontSize: '0.75rem',
                fontWeight: 600
              }}
            >
              Broadcasting your screen to {targetFriendName}
            </div>
          </div>
        ) : (
          /* Empty / Idle State */
          <div
            style={{
              padding: '32px 16px',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '10px',
              color: 'var(--text-secondary)'
            }}
          >
            <div
              style={{
                width: '48px',
                height: '48px',
                borderRadius: '50%',
                backgroundColor: 'var(--bg-tertiary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--accent-color)'
              }}
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="3" width="20" height="14" rx="2" ry="2"/>
                <line x1="8" y1="21" x2="16" y2="21"/>
                <line x1="12" y1="17" x2="12" y2="21"/>
              </svg>
            </div>
            <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
              No Screen Currently Shared
            </div>
            <p style={{ fontSize: '0.75rem', maxWidth: '280px', color: 'var(--text-muted)' }}>
              Click <strong>Share My Screen</strong> to let {targetFriendName} view your editor and debugging flow live.
            </p>
          </div>
        )}
      </div>

      {error && (
        <div
          style={{
            padding: '6px 12px',
            backgroundColor: 'var(--badge-error-bg)',
            color: 'var(--badge-error-text)',
            fontSize: '0.75rem'
          }}
        >
          {error}
        </div>
      )}
    </div>
  );
}
