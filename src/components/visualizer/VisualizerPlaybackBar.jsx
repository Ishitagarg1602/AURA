import React, { useEffect, useRef } from 'react';

/**
 * Shared Playback Control Bar for Graphical Learning Visualizers
 * Supports Play/Pause, Step Prev/Next, Restart, Speed Toggle, and Step Scrubber.
 */
export default function VisualizerPlaybackBar({
  currentStep = 0,
  totalSteps = 1,
  isPlaying = false,
  onPlayPause = () => {},
  onNextStep = () => {},
  onPrevStep = () => {},
  onRestart = () => {},
  onStepChange = () => {},
  speed = 1,
  onSpeedChange = () => {}
}) {
  const safeTotal = Math.max(1, totalSteps);
  const progressPercent = Math.min(100, Math.round(((currentStep + 1) / safeTotal) * 100));

  // Auto-play timer
  const timerRef = useRef(null);

  useEffect(() => {
    if (isPlaying) {
      const intervalMs = Math.round(1200 / speed);
      timerRef.current = setInterval(() => {
        if (currentStep < safeTotal - 1) {
          onNextStep();
        } else {
          onPlayPause(false); // Stop when end is reached
        }
      }, intervalMs);
    } else {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [isPlaying, currentStep, safeTotal, speed, onNextStep, onPlayPause]);

  return (
    <div
      style={{
        padding: '12px 18px',
        backgroundColor: 'var(--bg-tertiary)',
        borderTop: '1px solid var(--border-color)',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px'
      }}
    >
      {/* Step Scrubber & Progress */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', minWidth: '85px' }}>
          Step {currentStep + 1} / {safeTotal}
        </span>

        {/* Range Slider */}
        <input
          type="range"
          min={0}
          max={safeTotal - 1}
          value={currentStep}
          onChange={(e) => onStepChange(Number(e.target.value))}
          style={{
            flex: 1,
            accentColor: 'var(--accent-color)',
            cursor: 'pointer',
            height: '6px'
          }}
        />

        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', minWidth: '40px', textAlign: 'right' }}>
          {progressPercent}%
        </span>
      </div>

      {/* Button Controls Row */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
        {/* Playback Action Buttons */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          {/* Restart */}
          <button
            onClick={onRestart}
            title="Restart from beginning"
            style={{
              padding: '6px 10px',
              backgroundColor: 'var(--bg-secondary)',
              border: '1px solid var(--border-color)',
              borderRadius: '6px',
              color: 'var(--text-primary)',
              fontSize: '0.8rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px'
            }}
          >
            <span>🔄</span>
            <span>Restart</span>
          </button>

          {/* Previous Step */}
          <button
            onClick={onPrevStep}
            disabled={currentStep === 0}
            title="Previous step"
            style={{
              padding: '6px 12px',
              backgroundColor: 'var(--bg-secondary)',
              border: '1px solid var(--border-color)',
              borderRadius: '6px',
              color: 'var(--text-primary)',
              fontSize: '0.82rem',
              cursor: currentStep === 0 ? 'not-allowed' : 'pointer',
              opacity: currentStep === 0 ? 0.45 : 1
            }}
          >
            ⏮ Prev
          </button>

          {/* Play / Pause Primary Button */}
          <button
            onClick={() => onPlayPause(!isPlaying)}
            style={{
              padding: '6px 18px',
              backgroundColor: 'var(--accent-color)',
              border: 'none',
              borderRadius: '6px',
              color: '#ffffff',
              fontSize: '0.82rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              boxShadow: 'var(--aura-glow)',
              transition: 'all 0.15s ease'
            }}
          >
            <span>{isPlaying ? '⏸' : '▶'}</span>
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </button>

          {/* Next Step */}
          <button
            onClick={onNextStep}
            disabled={currentStep >= safeTotal - 1}
            title="Next step"
            style={{
              padding: '6px 12px',
              backgroundColor: 'var(--bg-secondary)',
              border: '1px solid var(--border-color)',
              borderRadius: '6px',
              color: 'var(--text-primary)',
              fontSize: '0.82rem',
              cursor: currentStep >= safeTotal - 1 ? 'not-allowed' : 'pointer',
              opacity: currentStep >= safeTotal - 1 ? 0.45 : 1
            }}
          >
            Next ⏭
          </button>
        </div>

        {/* Speed Selector */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>Speed:</span>
          {[0.5, 1, 1.5, 2].map((s) => (
            <button
              key={s}
              onClick={() => onSpeedChange(s)}
              style={{
                padding: '3px 8px',
                borderRadius: '4px',
                border: 'none',
                backgroundColor: speed === s ? 'var(--accent-color)' : 'var(--bg-secondary)',
                color: speed === s ? '#ffffff' : 'var(--text-secondary)',
                fontSize: '0.72rem',
                fontWeight: speed === s ? 700 : 500,
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
            >
              {s}x
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
