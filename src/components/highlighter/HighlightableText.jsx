import React, { useRef } from 'react';

/**
 * Pure React Safe Text Highlighter Component
 * Renders text with highlight marks without any unsafe innerHTML.
 */
export default function HighlightableText({
  text = '',
  section = 'description',
  annotations = [],
  onOpenPopover,
  onTriggerToolbar,
  style = {},
  className = ''
}) {
  const containerRef = useRef(null);

  // Handle user mouseup text selection
  const handleMouseUp = () => {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed) return;

    const selectedText = selection.toString();
    if (!selectedText || !selectedText.trim()) return;

    const container = containerRef.current;
    if (!container) return;

    // Verify selection is within this container
    if (!container.contains(selection.anchorNode) || !container.contains(selection.focusNode)) {
      return;
    }

    try {
      const range = selection.getRangeAt(0);
      const preCaretRange = range.cloneRange();
      preCaretRange.selectNodeContents(container);
      preCaretRange.setEnd(range.startContainer, range.startOffset);

      const startOffset = preCaretRange.toString().length;
      const endOffset = startOffset + selectedText.length;

      const rect = range.getBoundingClientRect();
      const containerRect = container.getBoundingClientRect();
      const top = (rect && rect.top > 0) ? rect.top : (containerRect.top + 20);
      const left = (rect && rect.left > 0) ? (rect.left + (rect.width || 80) / 2) : (containerRect.left + 140);

      onTriggerToolbar({
        section,
        text: selectedText,
        startOffset,
        endOffset,
        position: {
          top,
          left
        }
      });
    } catch (err) {
      console.warn('[HighlightableText] Range calculation error:', err);
    }
  };

  // Filter & sanitize annotations for this section
  const sectionAnnotations = annotations
    .filter((a) => a.targetType === 'problem' && (a.section === section || !a.section))
    .map((ann) => {
      let start = ann.startOffset;
      let end = ann.endOffset;

      // Fallback: search for snippet if offsets are missing or out of bounds
      if (typeof start !== 'number' || typeof end !== 'number' || start < 0 || end > text.length || start >= end) {
        if (ann.text) {
          const idx = text.indexOf(ann.text);
          if (idx >= 0) {
            start = idx;
            end = idx + ann.text.length;
          }
        }
      }

      return {
        ...ann,
        startOffset: Math.max(0, start ?? 0),
        endOffset: Math.min(text.length, end ?? 0)
      };
    })
    .filter((a) => a.startOffset < a.endOffset)
    .sort((a, b) => a.startOffset - b.startOffset);

  // Segment text into non-overlapping plain and highlighted chunks
  const segments = [];
  let lastIndex = 0;

  for (let i = 0; i < sectionAnnotations.length; i++) {
    const ann = sectionAnnotations[i];
    let start = Math.max(lastIndex, ann.startOffset);
    let end = ann.endOffset;

    // Skip if completely engulfed by previous chunk
    if (start >= end || start >= text.length) continue;

    // Plain text before highlight
    if (start > lastIndex) {
      segments.push(
        <React.Fragment key={`plain_${lastIndex}_${start}`}>
          {text.substring(lastIndex, start)}
        </React.Fragment>
      );
    }

    // Highlighted text chunk
    const highlightedChunk = text.substring(start, end);
    const colorClass = `aura-hl-${ann.color || 'yellow'}`;
    const noteClass = ann.note ? 'aura-hl-has-note' : '';

    segments.push(
      <mark
        key={`hl_${ann.id}_${start}`}
        className={`aura-hl-text ${colorClass} ${noteClass}`}
        title={ann.note ? `Note: "${ann.note}" (Click to view)` : 'Click to view / add note'}
        onClick={(e) => {
          e.stopPropagation();
          const rect = e.currentTarget.getBoundingClientRect();
          onOpenPopover(ann, {
            top: rect.top,
            left: rect.left + rect.width / 2
          });
        }}
      >
        {highlightedChunk}
      </mark>
    );

    lastIndex = end;
  }

  // Trailing plain text
  if (lastIndex < text.length) {
    segments.push(
      <React.Fragment key={`plain_tail_${lastIndex}`}>
        {text.substring(lastIndex)}
      </React.Fragment>
    );
  }

  return (
    <div
      ref={containerRef}
      onMouseUp={handleMouseUp}
      style={{
        userSelect: 'text',
        cursor: 'text',
        lineHeight: 1.6,
        whiteSpace: 'pre-wrap',
        ...style
      }}
      className={className}
    >
      {segments.length > 0 ? segments : text}
    </div>
  );
}
