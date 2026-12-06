import React, { useState, useRef, useEffect } from 'react';
import { getRealtimeHttpBase } from '../../utils/realtimeConfig';

export default function VoiceMessagePlayer({ message, currentUserId }) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(message.durationSec || 0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const audioRef = useRef(null);

  const isMe = message.senderId === currentUserId;

  // Extract filename cleanly from any audioUrl or filename property
  let cleanFilename = message.filename;
  if (!cleanFilename && message.audioUrl) {
    cleanFilename = message.audioUrl.split('/').pop();
  }

  const audioSrc = message.audioData && message.audioData.startsWith('data:')
    ? message.audioData
    : cleanFilename
    ? `${getRealtimeHttpBase()}/api/voice/audio/${cleanFilename}`
    : (message.audioUrl || '');

  const formatSecs = (sec) => {
    if (isNaN(sec) || !isFinite(sec)) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  const togglePlay = () => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current.play().then(() => {
        setIsPlaying(true);
      }).catch(err => {
        console.error('Audio play error:', err);
      });
    }
  };

  const handleTimeUpdate = () => {
    if (!audioRef.current) return;
    setCurrentTime(audioRef.current.currentTime);
  };

  const handleLoadedMetadata = () => {
    if (!audioRef.current) return;
    if (audioRef.current.duration && isFinite(audioRef.current.duration)) {
      setDuration(audioRef.current.duration);
    }
  };

  const handleSeek = (e) => {
    if (!audioRef.current) return;
    const seekTo = parseFloat(e.target.value);
    audioRef.current.currentTime = seekTo;
    setCurrentTime(seekTo);
  };

  const handleSpeedToggle = () => {
    const nextRate = playbackRate === 1 ? 1.5 : playbackRate === 1.5 ? 2.0 : 1;
    setPlaybackRate(nextRate);
    if (audioRef.current) {
      audioRef.current.playbackRate = nextRate;
    }
  };

  const formatTimestamp = (isoDate) => {
    if (!isoDate) return '';
    try {
      const d = new Date(isoDate);
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: isMe ? 'flex-end' : 'flex-start',
        marginBottom: '12px'
      }}
    >
      <div
        style={{
          maxWidth: '85%',
          backgroundColor: isMe ? 'var(--accent-light)' : 'var(--bg-tertiary)',
          border: isMe ? '1px solid var(--accent-color)' : '1px solid var(--border-color)',
          borderRadius: isMe ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
          padding: '10px 14px',
          boxShadow: '0 2px 8px rgba(0, 0, 0, 0.2)'
        }}
      >
        {/* Header: Sender tag & Time */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            marginBottom: '6px',
            fontSize: '0.72rem'
          }}
        >
          <span style={{ fontWeight: 700, color: isMe ? 'var(--accent-color)' : 'var(--text-primary)' }}>
            {isMe ? 'You (Voice Note)' : `${message.senderName || 'Friend'} (Voice Note)`}
          </span>
          <span style={{ color: 'var(--text-muted)' }}>
            {formatTimestamp(message.createdAt || message.timestamp)}
          </span>
        </div>

        {/* Audio Player Row */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            onClick={togglePlay}
            aria-label={isPlaying ? 'Pause voice message' : 'Play voice message'}
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '50%',
              backgroundColor: isMe ? 'var(--accent-color)' : 'var(--bg-secondary)',
              color: '#ffffff',
              border: 'none',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '0.9rem',
              flexShrink: 0,
              boxShadow: '0 2px 6px rgba(0,0,0,0.25)'
            }}
          >
            {isPlaying ? '⏸' : '▶'}
          </button>

          {/* Seek Bar */}
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '2px' }}>
            <input
              type="range"
              min="0"
              max={duration || 1}
              step="0.05"
              value={currentTime}
              onChange={handleSeek}
              style={{
                width: '100%',
                accentColor: 'var(--accent-color)',
                cursor: 'pointer',
                height: '4px'
              }}
            />
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '0.68rem',
                color: 'var(--text-secondary)',
                fontFamily: 'monospace'
              }}
            >
              <span>{formatSecs(currentTime)}</span>
              <span>{formatSecs(duration)}</span>
            </div>
          </div>

          {/* Speed Toggle */}
          <button
            onClick={handleSpeedToggle}
            title="Adjust Playback Speed"
            style={{
              padding: '2px 6px',
              backgroundColor: 'var(--bg-secondary)',
              border: '1px solid var(--border-color)',
              borderRadius: '4px',
              fontSize: '0.68rem',
              fontWeight: 700,
              color: 'var(--text-secondary)',
              cursor: 'pointer'
            }}
          >
            {playbackRate}x
          </button>
        </div>

        {/* Hidden Audio Element */}
        <audio
          ref={audioRef}
          src={audioSrc}
          onTimeUpdate={handleTimeUpdate}
          onLoadedMetadata={handleLoadedMetadata}
          onEnded={() => {
            setIsPlaying(false);
            setCurrentTime(0);
          }}
        />
      </div>
    </div>
  );
}
