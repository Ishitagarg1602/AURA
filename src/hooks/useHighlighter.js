import { useState, useEffect, useCallback, useRef } from 'react';

function getScopedStorageKey(userId, problemSlug, language) {
  const uid = userId || 'usr_saanvi';
  const slug = problemSlug || 'two-sum';
  const lang = language || 'JAVA';
  return `aura_annotations_${uid}_${slug}_${lang}`;
}

function loadScopedAnnotations(userId, problemSlug, language) {
  if (typeof window === 'undefined') return [];
  const scopedKey = getScopedStorageKey(userId, problemSlug, language);
  const legacyKey = `aura_annotations_${problemSlug}`;

  try {
    const stored = localStorage.getItem(scopedKey);
    if (stored) {
      const parsed = JSON.parse(stored);
      if (Array.isArray(parsed)) return parsed;
    }

    // Backward-compatibility: migrate existing annotations for this owner
    const legacyStored = localStorage.getItem(legacyKey);
    if (legacyStored) {
      const parsed = JSON.parse(legacyStored);
      if (Array.isArray(parsed)) {
        const owned = parsed.filter((a) => {
          const isOwner = !a.senderId || a.senderId === userId;
          if (!isOwner) return false;
          if (a.targetType === 'code' && a.language && a.language !== language) return false;
          return true;
        });
        if (owned.length > 0) {
          localStorage.setItem(scopedKey, JSON.stringify(owned));
          return owned;
        }
      }
    }
  } catch (err) {
    console.warn('[useHighlighter] Error reading scoped annotations:', err);
  }
  return [];
}

/**
 * Custom React Hook for Highlighter Pen Annotations
 * Scoped by user, problemSlug, and language, and synchronized over Socket.io in active sessions.
 */
export function useHighlighter({
  problemSlug = 'two-sum',
  language = 'JAVA',
  sessionId = null,
  userId = 'usr_saanvi',
  username = 'Saanvi Gupta',
  socketHook = null
} = {}) {
  const isApplyingRemoteRef = useRef(false);
  const isFirstRenderRef = useRef(true);

  const [annotations, setAnnotations] = useState(() => {
    return loadScopedAnnotations(userId, problemSlug, language);
  });
  const [activePopover, setActivePopover] = useState(null); // { annotation, position: { top, left } }
  const [floatingToolbar, setFloatingToolbar] = useState(null); // { position: { top, left }, pendingSelection }

  const {
    sendAddAnnotation,
    sendRemoveAnnotation,
    fetchAnnotations,
    onAnnotationSynced,
    onAnnotationRemoved,
    onAnnotationsLoaded
  } = socketHook || {};

  // 1. Load Initial Annotations (LocalStorage when changing problems/language, Socket when in active session)
  useEffect(() => {
    // Skip on first render as useState initializer already read localStorage
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      if (!sessionId) return;
    }

    // When no active session, reload from LocalStorage on problemSlug or language switch
    if (!sessionId) {
      const loaded = loadScopedAnnotations(userId, problemSlug, language);
      setAnnotations(loaded);
      return;
    }

    // In active session: fetch remote session state
    if (fetchAnnotations && sessionId) {
      fetchAnnotations(sessionId, problemSlug, (res) => {
        if (res && res.success && Array.isArray(res.annotations)) {
          isApplyingRemoteRef.current = true;
          setAnnotations(res.annotations);
          isApplyingRemoteRef.current = false;
        }
      });
    }
  }, [problemSlug, language, userId, sessionId, fetchAnnotations]);

  // 2. Sync to LocalStorage when annotations change (scoped by user, problem, language)
  useEffect(() => {
    try {
      const scopedKey = getScopedStorageKey(userId, problemSlug, language);
      localStorage.setItem(scopedKey, JSON.stringify(annotations));
    } catch (e) {}
  }, [annotations, userId, problemSlug, language]);

  // 3. Real-time Socket Listeners for Active Sessions
  useEffect(() => {
    if (!sessionId) return;

    // A. Remote annotation added or updated
    let unsubSync = () => {};
    if (onAnnotationSynced) {
      unsubSync = onAnnotationSynced((data) => {
        if (!data || data.sessionId !== sessionId || data.problemSlug !== problemSlug) return;
        const incoming = data.annotation;
        if (!incoming || !incoming.id) return;

        setAnnotations((prev) => {
          const idx = prev.findIndex((a) => a.id === incoming.id);
          if (idx >= 0) {
            // Update existing
            const updated = [...prev];
            updated[idx] = incoming;
            return updated;
          }
          // Append new
          return [...prev, incoming];
        });
      });
    }

    // B. Remote annotation removed
    let unsubRemove = () => {};
    if (onAnnotationRemoved) {
      unsubRemove = onAnnotationRemoved((data) => {
        if (!data || data.sessionId !== sessionId || data.problemSlug !== problemSlug) return;
        setAnnotations((prev) => prev.filter((a) => a.id !== data.annotationId));
        setActivePopover((curr) => (curr?.annotation?.id === data.annotationId ? null : curr));
      });
    }

    // C. Bulk annotations loaded on join/reconnect
    let unsubLoaded = () => {};
    if (onAnnotationsLoaded) {
      unsubLoaded = onAnnotationsLoaded((data) => {
        if (!data || data.sessionId !== sessionId || data.problemSlug !== problemSlug) return;
        if (Array.isArray(data.annotations)) {
          setAnnotations(data.annotations);
        }
      });
    }

    return () => {
      if (typeof unsubSync === 'function') unsubSync();
      if (typeof unsubRemove === 'function') unsubRemove();
      if (typeof unsubLoaded === 'function') unsubLoaded();
    };
  }, [sessionId, problemSlug, onAnnotationSynced, onAnnotationRemoved, onAnnotationsLoaded]);

  /**
   * Action: Add or Update an Annotation (Problem text or Code Line)
   */
  const addAnnotation = useCallback((annotationPayload) => {
    const annotationId = annotationPayload.id || `hl_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const newAnnotation = {
      ...annotationPayload,
      id: annotationId,
      problemSlug,
      senderId: userId,
      senderName: username,
      color: annotationPayload.color || 'yellow',
      createdAt: annotationPayload.createdAt || new Date().toISOString()
    };

    setAnnotations((prev) => {
      const idx = prev.findIndex((a) => a.id === annotationId);
      if (idx >= 0) {
        const updated = [...prev];
        updated[idx] = newAnnotation;
        return updated;
      }
      return [...prev, newAnnotation];
    });

    // Sync to backend if session is active
    if (sendAddAnnotation && sessionId) {
      sendAddAnnotation(sessionId, problemSlug, newAnnotation);
    }

    setFloatingToolbar(null);
    return newAnnotation;
  }, [problemSlug, userId, username, sessionId, sendAddAnnotation]);

  /**
   * Action: Update Note on an Annotation
   */
  const updateAnnotationNote = useCallback((annotationId, noteText) => {
    setAnnotations((prev) => {
      const target = prev.find((a) => a.id === annotationId);
      if (!target) return prev;

      const updated = { ...target, note: noteText };
      if (sendAddAnnotation && sessionId) {
        sendAddAnnotation(sessionId, problemSlug, updated);
      }
      return prev.map((a) => (a.id === annotationId ? updated : a));
    });

    setActivePopover((curr) => {
      if (curr?.annotation?.id === annotationId) {
        return { ...curr, annotation: { ...curr.annotation, note: noteText } };
      }
      return curr;
    });
  }, [sessionId, problemSlug, sendAddAnnotation]);

  /**
   * Action: Remove Annotation
   */
  const removeAnnotation = useCallback((annotationId) => {
    setAnnotations((prev) => prev.filter((a) => a.id !== annotationId));
    setActivePopover(null);

    if (sendRemoveAnnotation && sessionId) {
      sendRemoveAnnotation(sessionId, problemSlug, annotationId);
    }
  }, [sessionId, problemSlug, sendRemoveAnnotation]);

  // Filter helpers
  const problemAnnotations = annotations.filter((a) => a.targetType === 'problem');
  const codeAnnotations = annotations.filter((a) => a.targetType === 'code' && (!a.language || a.language === language));

  return {
    annotations,
    problemAnnotations,
    codeAnnotations,
    activePopover,
    setActivePopover,
    floatingToolbar,
    setFloatingToolbar,
    addAnnotation,
    updateAnnotationNote,
    removeAnnotation
  };
}
