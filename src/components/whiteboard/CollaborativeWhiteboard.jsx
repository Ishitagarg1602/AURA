import React, { useEffect, useRef, useState, useCallback } from 'react';
import { fabric } from 'fabric';
import { jsPDF } from 'jspdf';

// Preset color options
const COLOR_PRESETS = [
  '#6366f1', // Indigo / AURA brand
  '#a855f7', // Purple
  '#ec4899', // Pink
  '#ef4444', // Red
  '#f97316', // Orange
  '#eab308', // Yellow
  '#10b981', // Emerald
  '#06b6d4', // Cyan
  '#f8fafc', // Light White
  '#1e293b'  // Dark Slate
];

const STROKE_WIDTHS = [2, 4, 8, 14];

export default function CollaborativeWhiteboard({
  sessionId,
  currentUserId,
  currentUserName = 'Collaborator',
  friendName = 'Friend',
  socketHook,
  isExpanded = false,
  onToggleExpand = null,
  onClose = null
}) {
  const containerRef = useRef(null);
  const canvasElementRef = useRef(null);
  const fabricCanvasRef = useRef(null);

  // Active Tool: 'select' | 'pen' | 'rect' | 'circle' | 'line' | 'arrow' | 'text' | 'sticky' | 'eraser'
  const [activeTool, setActiveTool] = useState('pen');
  const [selectedColor, setSelectedColor] = useState('#6366f1');
  const [strokeWidth, setStrokeWidth] = useState(4);
  const [activeObjectSelected, setActiveObjectSelected] = useState(false);
  const [peerSyncNotice, setPeerSyncNotice] = useState(null);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [syncStatus, setSyncStatus] = useState('synced'); // 'synced' | 'saving' | 'offline'

  // Undo / Redo Stacks (Store serialized object arrays)
  const undoStackRef = useRef([]);
  const redoStackRef = useRef([]);
  const isApplyingRemoteRef = useRef(false);
  const isDrawingShapeRef = useRef(false);
  const shapeStartRef = useRef({ x: 0, y: 0 });
  const activeTempShapeRef = useRef(null);

  // Destructure socket emitters and listeners
  const {
    isConnected = false,
    sendWhiteboardStroke,
    sendWhiteboardModify,
    sendWhiteboardDelete,
    sendWhiteboardClear,
    sendWhiteboardUndoRedo,
    fetchWhiteboardState,
    onWhiteboardStrokeReceived,
    onWhiteboardObjectModified,
    onWhiteboardObjectDeleted,
    onWhiteboardCleared,
    onWhiteboardStateUpdated,
    onWhiteboardStateLoaded
  } = socketHook || {};

  // Custom properties to preserve when serializing Fabric objects
  const CUSTOM_PROPS = ['id', 'senderId', 'senderName', 'customType', 'selectable'];

  /**
   * Push current canvas state to Undo stack
   */
  const saveStateToUndo = useCallback(() => {
    if (!fabricCanvasRef.current || isApplyingRemoteRef.current) return;
    const canvas = fabricCanvasRef.current;
    const serialized = canvas.getObjects().map((obj) => obj.toObject(CUSTOM_PROPS));
    undoStackRef.current.push(serialized);
    if (undoStackRef.current.length > 30) {
      undoStackRef.current.shift();
    }
    redoStackRef.current = [];
    setCanUndo(undoStackRef.current.length > 0);
    setCanRedo(false);
  }, []);

  /**
   * Initialize Fabric Canvas
   */
  useEffect(() => {
    if (!canvasElementRef.current || !containerRef.current) return;

    const width = containerRef.current.clientWidth || 800;
    const height = containerRef.current.clientHeight || 500;

    const canvas = new fabric.Canvas(canvasElementRef.current, {
      width,
      height,
      backgroundColor: '#1C1C1C',
      selection: true,
      preserveObjectStacking: true,
      stopContextMenu: true
    });

    fabricCanvasRef.current = canvas;

    // Configure default drawing brush
    canvas.freeDrawingBrush = new fabric.PencilBrush(canvas);
    canvas.freeDrawingBrush.color = selectedColor;
    canvas.freeDrawingBrush.width = strokeWidth;
    canvas.isDrawingMode = activeTool === 'pen';

    // 1. Path created (Freehand pen stroke)
    canvas.on('path:created', (e) => {
      if (isApplyingRemoteRef.current) return;
      const path = e.path;
      if (!path) return;

      const objId = `stroke_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      path.id = objId;
      path.senderId = currentUserId;
      path.senderName = currentUserName;

      const serialized = path.toObject(CUSTOM_PROPS);
      saveStateToUndo();

      if (sendWhiteboardStroke && sessionId) {
        setSyncStatus('saving');
        sendWhiteboardStroke(sessionId, serialized, () => {
          setSyncStatus('synced');
        });
      }
    });

    // 2. Object modified (Moved, resized, rotated)
    canvas.on('object:modified', (e) => {
      if (isApplyingRemoteRef.current) return;
      const target = e.target;
      if (!target || !target.id) return;

      saveStateToUndo();

      const changes = {
        left: target.left,
        top: target.top,
        scaleX: target.scaleX,
        scaleY: target.scaleY,
        angle: target.angle,
        width: target.width,
        height: target.height
      };

      if (sendWhiteboardModify && sessionId) {
        setSyncStatus('saving');
        sendWhiteboardModify(sessionId, target.id, changes, () => {
          setSyncStatus('synced');
        });
      }
    });

    // 3. Selection change
    canvas.on('selection:created', () => setActiveObjectSelected(true));
    canvas.on('selection:updated', () => setActiveObjectSelected(true));
    canvas.on('selection:cleared', () => setActiveObjectSelected(false));

    // Initial State Fetch from Backend Session State
    if (fetchWhiteboardState && sessionId) {
      fetchWhiteboardState(sessionId, (res) => {
        if (res && res.success && Array.isArray(res.objects) && res.objects.length > 0) {
          isApplyingRemoteRef.current = true;
          fabric.util.enlivenObjects(res.objects, (enlivened) => {
            canvas.clear();
            canvas.backgroundColor = '#1C1C1C';
            enlivened.forEach((obj) => canvas.add(obj));
            canvas.renderAll();
            isApplyingRemoteRef.current = false;
          });
        }
      });
    }

    return () => {
      canvas.dispose();
      fabricCanvasRef.current = null;
    };
  }, []); // Run once on mount

  /**
   * Handle responsive resize
   */
  useEffect(() => {
    const handleResize = () => {
      if (!containerRef.current || !fabricCanvasRef.current) return;
      const newWidth = containerRef.current.clientWidth;
      const newHeight = containerRef.current.clientHeight;
      if (newWidth && newHeight) {
        fabricCanvasRef.current.setWidth(newWidth);
        fabricCanvasRef.current.setHeight(newHeight);
        fabricCanvasRef.current.renderAll();
      }
    };

    window.addEventListener('resize', handleResize);
    // Also trigger on expanded state toggle
    handleResize();

    return () => window.removeEventListener('resize', handleResize);
  }, [isExpanded]);

  /**
   * Update active tool, color, stroke width on canvas
   */
  useEffect(() => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;

    if (activeTool === 'pen') {
      canvas.isDrawingMode = true;
      canvas.freeDrawingBrush.color = selectedColor;
      canvas.freeDrawingBrush.width = Number(strokeWidth);
      canvas.selection = false;
      canvas.defaultCursor = 'crosshair';
      canvas.forEachObject((o) => (o.selectable = false));
    } else if (activeTool === 'select') {
      canvas.isDrawingMode = false;
      canvas.selection = true;
      canvas.defaultCursor = 'default';
      canvas.forEachObject((o) => (o.selectable = true));
    } else if (activeTool === 'eraser') {
      canvas.isDrawingMode = false;
      canvas.selection = false;
      canvas.defaultCursor = 'not-allowed';
      canvas.forEachObject((o) => (o.selectable = true));
    } else {
      // Shape / text / sticky tools
      canvas.isDrawingMode = false;
      canvas.selection = false;
      canvas.defaultCursor = 'crosshair';
      canvas.forEachObject((o) => (o.selectable = false));
    }
  }, [activeTool, selectedColor, strokeWidth]);

  /**
   * Mouse events for Shapes (Rectangle, Circle, Line, Arrow, Text, Sticky Note, Eraser)
   */
  useEffect(() => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;

    const handleMouseDown = (e) => {
      if (activeTool === 'pen' || activeTool === 'select') return;

      const pointer = canvas.getPointer(e.e);

      // Eraser click on object
      if (activeTool === 'eraser') {
        const target = e.target;
        if (target && target.id) {
          saveStateToUndo();
          canvas.remove(target);
          canvas.renderAll();
          if (sendWhiteboardDelete && sessionId) {
            sendWhiteboardDelete(sessionId, target.id);
          }
        }
        return;
      }

      // Add Text Tool
      if (activeTool === 'text') {
        const textObj = new fabric.IText('Click to edit text', {
          left: pointer.x,
          top: pointer.y,
          fontFamily: 'Inter, sans-serif',
          fontSize: 18,
          fill: selectedColor,
          editable: true,
          id: `text_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
          senderId: currentUserId,
          senderName: currentUserName
        });
        canvas.add(textObj);
        canvas.setActiveObject(textObj);
        textObj.enterEditing();
        saveStateToUndo();
        if (sendWhiteboardStroke && sessionId) {
          sendWhiteboardStroke(sessionId, textObj.toObject(CUSTOM_PROPS));
        }
        setActiveTool('select');
        return;
      }

      // Add Sticky Note Tool
      if (activeTool === 'sticky') {
        const stickyBox = new fabric.Textbox('📌 Sticky Note\n• Dry-run logic\n• Key insight', {
          left: pointer.x,
          top: pointer.y,
          width: 170,
          fontSize: 14,
          fontFamily: 'Inter, sans-serif',
          lineHeight: 1.3,
          backgroundColor: '#fef08a', // warm yellow
          fill: '#0f172a', // crisp dark slate text for high contrast
          stroke: null,
          strokeWidth: 0,
          padding: 12,
          rx: 8,
          ry: 8,
          shadow: new fabric.Shadow({
            color: 'rgba(0,0,0,0.3)',
            blur: 10,
            offsetX: 2,
            offsetY: 4
          }),
          id: `sticky_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
          senderId: currentUserId,
          senderName: currentUserName,
          customType: 'sticky'
        });
        canvas.add(stickyBox);
        canvas.setActiveObject(stickyBox);
        saveStateToUndo();
        if (sendWhiteboardStroke && sessionId) {
          sendWhiteboardStroke(sessionId, stickyBox.toObject(CUSTOM_PROPS));
        }
        setActiveTool('select');
        return;
      }

      // Geometric shapes (Rect, Circle, Line, Arrow)
      isDrawingShapeRef.current = true;
      shapeStartRef.current = { x: pointer.x, y: pointer.y };

      const shapeId = `shape_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      let newShape = null;

      if (activeTool === 'rect') {
        newShape = new fabric.Rect({
          left: pointer.x,
          top: pointer.y,
          width: 1,
          height: 1,
          fill: 'transparent',
          stroke: selectedColor,
          strokeWidth: Number(strokeWidth),
          strokeUniform: true,
          id: shapeId,
          senderId: currentUserId,
          senderName: currentUserName
        });
      } else if (activeTool === 'circle') {
        newShape = new fabric.Ellipse({
          left: pointer.x,
          top: pointer.y,
          rx: 1,
          ry: 1,
          fill: 'transparent',
          stroke: selectedColor,
          strokeWidth: Number(strokeWidth),
          strokeUniform: true,
          id: shapeId,
          senderId: currentUserId,
          senderName: currentUserName
        });
      } else if (activeTool === 'line') {
        newShape = new fabric.Line([pointer.x, pointer.y, pointer.x, pointer.y], {
          stroke: selectedColor,
          strokeWidth: Number(strokeWidth),
          id: shapeId,
          senderId: currentUserId,
          senderName: currentUserName
        });
      } else if (activeTool === 'arrow') {
        // Line component of arrow
        newShape = new fabric.Line([pointer.x, pointer.y, pointer.x, pointer.y], {
          stroke: selectedColor,
          strokeWidth: Number(strokeWidth),
          id: shapeId,
          senderId: currentUserId,
          senderName: currentUserName,
          customType: 'arrow'
        });
      }

      if (newShape) {
        canvas.add(newShape);
        activeTempShapeRef.current = newShape;
      }
    };

    const handleMouseMove = (e) => {
      if (!isDrawingShapeRef.current || !activeTempShapeRef.current) return;

      const pointer = canvas.getPointer(e.e);
      const start = shapeStartRef.current;
      const shape = activeTempShapeRef.current;

      if (activeTool === 'rect') {
        const left = Math.min(start.x, pointer.x);
        const top = Math.min(start.y, pointer.y);
        const width = Math.abs(pointer.x - start.x);
        const height = Math.abs(pointer.y - start.y);
        shape.set({ left, top, width, height });
      } else if (activeTool === 'circle') {
        const rx = Math.abs(pointer.x - start.x) / 2;
        const ry = Math.abs(pointer.y - start.y) / 2;
        const left = Math.min(start.x, pointer.x);
        const top = Math.min(start.y, pointer.y);
        shape.set({ left, top, rx, ry });
      } else if (activeTool === 'line' || activeTool === 'arrow') {
        shape.set({ x2: pointer.x, y2: pointer.y });
      }

      canvas.renderAll();
    };

    const handleMouseUp = () => {
      if (!isDrawingShapeRef.current) return;
      isDrawingShapeRef.current = false;

      const shape = activeTempShapeRef.current;
      activeTempShapeRef.current = null;

      if (!shape) return;

      // Finalize Arrow: append arrowhead triangle
      if (activeTool === 'arrow') {
        const x1 = shape.x1;
        const y1 = shape.y1;
        const x2 = shape.x2;
        const y2 = shape.y2;
        const angle = Math.atan2(y2 - y1, x2 - x1) * (180 / Math.PI);
        const headLength = Math.max(12, Number(strokeWidth) * 3);

        const head = new fabric.Triangle({
          left: x2,
          top: y2,
          angle: angle + 90,
          width: headLength,
          height: headLength,
          fill: selectedColor,
          originX: 'center',
          originY: 'center',
          selectable: false
        });

        canvas.remove(shape);

        const arrowGroup = new fabric.Group([shape, head], {
          id: shape.id || `arrow_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          senderId: currentUserId,
          senderName: currentUserName,
          customType: 'arrow'
        });

        canvas.add(arrowGroup);
        saveStateToUndo();

        if (sendWhiteboardStroke && sessionId) {
          sendWhiteboardStroke(sessionId, arrowGroup.toObject(CUSTOM_PROPS));
        }
      } else {
        shape.setCoords();
        saveStateToUndo();
        if (sendWhiteboardStroke && sessionId) {
          sendWhiteboardStroke(sessionId, shape.toObject(CUSTOM_PROPS));
        }
      }

      setActiveTool('select');
    };

    canvas.on('mouse:down', handleMouseDown);
    canvas.on('mouse:move', handleMouseMove);
    canvas.on('mouse:up', handleMouseUp);

    return () => {
      canvas.off('mouse:down', handleMouseDown);
      canvas.off('mouse:move', handleMouseMove);
      canvas.off('mouse:up', handleMouseUp);
    };
  }, [activeTool, selectedColor, strokeWidth, currentUserId, currentUserName, sessionId, sendWhiteboardStroke, sendWhiteboardDelete, saveStateToUndo]);

  /**
   * Real-Time Socket Event Listeners
   */
  useEffect(() => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;

    // 1. Remote stroke / object received
    let unsubStroke = () => {};
    if (onWhiteboardStrokeReceived) {
      unsubStroke = onWhiteboardStrokeReceived((data) => {
        if (!data || data.sessionId !== sessionId) return;
        const payload = data.strokeData;
        if (!payload || !payload.id) return;

        // Skip if object is already on canvas
        const exists = canvas.getObjects().some((o) => o.id === payload.id);
        if (exists) return;

        isApplyingRemoteRef.current = true;
        fabric.util.enlivenObjects([payload], (enlivenedObjects) => {
          enlivenedObjects.forEach((obj) => {
            obj.id = payload.id;
            obj.senderId = data.senderId;
            obj.senderName = data.senderName;
            canvas.add(obj);
          });
          canvas.renderAll();
          isApplyingRemoteRef.current = false;
        });

        setPeerSyncNotice(`✏️ ${data.senderName || friendName} added a stroke`);
        setTimeout(() => setPeerSyncNotice(null), 2500);
      });
    }

    // 2. Remote object modified
    let unsubModify = () => {};
    if (onWhiteboardObjectModified) {
      unsubModify = onWhiteboardObjectModified((data) => {
        if (!data || data.sessionId !== sessionId || !data.objectId || !data.changes) return;

        const target = canvas.getObjects().find((o) => o.id === data.objectId);
        if (!target) return;

        isApplyingRemoteRef.current = true;
        target.set(data.changes);
        target.setCoords();
        canvas.renderAll();
        isApplyingRemoteRef.current = false;

        setPeerSyncNotice(`🔄 ${friendName} moved an object`);
        setTimeout(() => setPeerSyncNotice(null), 2000);
      });
    }

    // 3. Remote object deleted
    let unsubDelete = () => {};
    if (onWhiteboardObjectDeleted) {
      unsubDelete = onWhiteboardObjectDeleted((data) => {
        if (!data || data.sessionId !== sessionId || !data.objectId) return;

        const target = canvas.getObjects().find((o) => o.id === data.objectId);
        if (!target) return;

        isApplyingRemoteRef.current = true;
        canvas.remove(target);
        canvas.renderAll();
        isApplyingRemoteRef.current = false;
      });
    }

    // 4. Remote canvas cleared
    let unsubClear = () => {};
    if (onWhiteboardCleared) {
      unsubClear = onWhiteboardCleared((data) => {
        if (!data || data.sessionId !== sessionId) return;

        isApplyingRemoteRef.current = true;
        canvas.clear();
        canvas.backgroundColor = '#1C1C1C';
        canvas.renderAll();
        undoStackRef.current = [];
        redoStackRef.current = [];
        setCanUndo(false);
        setCanRedo(false);
        isApplyingRemoteRef.current = false;

        setPeerSyncNotice(`🧹 Canvas cleared by ${data.senderName || friendName}`);
        setTimeout(() => setPeerSyncNotice(null), 3500);
      });
    }

    // 5. Remote Undo/Redo state update
    let unsubStateUpdated = () => {};
    if (onWhiteboardStateUpdated) {
      unsubStateUpdated = onWhiteboardStateUpdated((data) => {
        if (!data || data.sessionId !== sessionId || !Array.isArray(data.fullCanvasState)) return;

        isApplyingRemoteRef.current = true;
        fabric.util.enlivenObjects(data.fullCanvasState, (enlivened) => {
          canvas.clear();
          canvas.backgroundColor = '#1C1C1C';
          enlivened.forEach((obj) => canvas.add(obj));
          canvas.renderAll();
          isApplyingRemoteRef.current = false;
        });

        setPeerSyncNotice(`↩️ Canvas state updated by ${friendName}`);
        setTimeout(() => setPeerSyncNotice(null), 2500);
      });
    }

    return () => {
      if (typeof unsubStroke === 'function') unsubStroke();
      if (typeof unsubModify === 'function') unsubModify();
      if (typeof unsubDelete === 'function') unsubDelete();
      if (typeof unsubClear === 'function') unsubClear();
      if (typeof unsubStateUpdated === 'function') unsubStateUpdated();
    };
  }, [sessionId, friendName, onWhiteboardStrokeReceived, onWhiteboardObjectModified, onWhiteboardObjectDeleted, onWhiteboardCleared, onWhiteboardStateUpdated]);

  /**
   * Action: Undo
   */
  const handleUndo = () => {
    const canvas = fabricCanvasRef.current;
    if (!canvas || undoStackRef.current.length === 0) return;

    // Current state to Redo
    const currentState = canvas.getObjects().map((o) => o.toObject(CUSTOM_PROPS));
    redoStackRef.current.push(currentState);

    // Pop previous state
    const previousState = undoStackRef.current.pop();
    setCanUndo(undoStackRef.current.length > 0);
    setCanRedo(true);

    isApplyingRemoteRef.current = true;
    fabric.util.enlivenObjects(previousState, (objects) => {
      canvas.clear();
      canvas.backgroundColor = '#1C1C1C';
      objects.forEach((o) => canvas.add(o));
      canvas.renderAll();
      isApplyingRemoteRef.current = false;

      // Sync undo state to peers
      if (sendWhiteboardUndoRedo && sessionId) {
        sendWhiteboardUndoRedo(sessionId, previousState);
      }
    });
  };

  /**
   * Action: Redo
   */
  const handleRedo = () => {
    const canvas = fabricCanvasRef.current;
    if (!canvas || redoStackRef.current.length === 0) return;

    // Current state to Undo
    const currentState = canvas.getObjects().map((o) => o.toObject(CUSTOM_PROPS));
    undoStackRef.current.push(currentState);

    // Pop next state
    const nextState = redoStackRef.current.pop();
    setCanUndo(true);
    setCanRedo(redoStackRef.current.length > 0);

    isApplyingRemoteRef.current = true;
    fabric.util.enlivenObjects(nextState, (objects) => {
      canvas.clear();
      canvas.backgroundColor = '#1C1C1C';
      objects.forEach((o) => canvas.add(o));
      canvas.renderAll();
      isApplyingRemoteRef.current = false;

      // Sync redo state to peers
      if (sendWhiteboardUndoRedo && sessionId) {
        sendWhiteboardUndoRedo(sessionId, nextState);
      }
    });
  };

  /**
   * Action: Delete Selected Objects
   */
  const handleDeleteSelected = () => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;

    const activeObjects = canvas.getActiveObjects();
    if (!activeObjects || activeObjects.length === 0) return;

    saveStateToUndo();

    activeObjects.forEach((obj) => {
      canvas.remove(obj);
      if (obj.id && sendWhiteboardDelete && sessionId) {
        sendWhiteboardDelete(sessionId, obj.id);
      }
    });

    canvas.discardActiveObject();
    canvas.renderAll();
    setActiveObjectSelected(false);
  };

  /**
   * Action: Clear Canvas with confirmation
   */
  const handleClearCanvas = () => {
    const confirmClear = window.confirm(
      'Are you sure you want to clear the whiteboard for all participants in this session?'
    );
    if (!confirmClear) return;

    const canvas = fabricCanvasRef.current;
    if (!canvas) return;

    saveStateToUndo();

    canvas.clear();
    canvas.backgroundColor = '#1C1C1C';
    canvas.renderAll();

    if (sendWhiteboardClear && sessionId) {
      sendWhiteboardClear(sessionId);
    }
  };

  /**
   * Action: Export as PNG
   */
  const handleExportPNG = () => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;

    const dataUrl = canvas.toDataURL({
      format: 'png',
      quality: 1,
      multiplier: 2
    });

    const link = document.createElement('a');
    link.download = `aura-whiteboard-${sessionId || 'session'}.png`;
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  /**
   * Action: Export as PDF
   */
  const handleExportPDF = () => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;

    try {
      const dataUrl = canvas.toDataURL({
        format: 'png',
        quality: 1,
        multiplier: 1.5
      });

      const width = canvas.width || 800;
      const height = canvas.height || 600;
      const isLandscape = width >= height;

      const pdf = new jsPDF({
        orientation: isLandscape ? 'landscape' : 'portrait',
        unit: 'px',
        format: [width, height]
      });

      pdf.addImage(dataUrl, 'PNG', 0, 0, width, height);
      pdf.save(`aura-whiteboard-${sessionId || 'session'}.pdf`);
    } catch (err) {
      console.error('[CollaborativeWhiteboard] PDF export error:', err);
      alert('Failed to generate PDF. You can export as PNG instead.');
    }
  };

  return (
    <div
      ref={containerRef}
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        height: '100%',
        backgroundColor: 'var(--bg-primary)',
        borderRadius: isExpanded ? '0' : '10px',
        border: isExpanded ? 'none' : '1px solid var(--border-color)',
        overflow: 'hidden',
        position: 'relative',
        userSelect: 'none'
      }}
    >
      {/* Top Toolbar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '8px',
          padding: '8px 12px',
          backgroundColor: 'var(--bg-secondary)',
          borderBottom: '1px solid var(--border-color)',
          color: 'var(--text-primary)',
          zIndex: 10
        }}
      >
        {/* Left: Tools Group */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
          {/* Select Tool */}
          <button
            type="button"
            title="Select & Move (V)"
            onClick={() => setActiveTool('select')}
            style={{
              padding: '6px 10px',
              borderRadius: '6px',
              border: activeTool === 'select' ? 'none' : '1px solid var(--border-color)',
              backgroundColor: activeTool === 'select' ? 'var(--accent-color)' : 'var(--bg-tertiary)',
              color: activeTool === 'select' ? 'var(--accent-text)' : 'var(--text-primary)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '0.74rem',
              fontWeight: 600
            }}
          >
            <span>↖</span>
            <span>Select</span>
          </button>

          {/* Pen Tool */}
          <button
            type="button"
            title="Freehand Pen (P)"
            onClick={() => setActiveTool('pen')}
            style={{
              padding: '6px 10px',
              borderRadius: '6px',
              border: activeTool === 'pen' ? 'none' : '1px solid var(--border-color)',
              backgroundColor: activeTool === 'pen' ? 'var(--accent-color)' : 'var(--bg-tertiary)',
              color: activeTool === 'pen' ? 'var(--accent-text)' : 'var(--text-primary)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '0.74rem',
              fontWeight: 600
            }}
          >
            <span>✏️</span>
            <span>Pen</span>
          </button>

          {/* Rectangle */}
          <button
            type="button"
            title="Rectangle (R)"
            onClick={() => setActiveTool('rect')}
            style={{
              padding: '6px 10px',
              borderRadius: '6px',
              border: activeTool === 'rect' ? 'none' : '1px solid var(--border-color)',
              backgroundColor: activeTool === 'rect' ? 'var(--accent-color)' : 'var(--bg-tertiary)',
              color: activeTool === 'rect' ? 'var(--accent-text)' : 'var(--text-primary)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '0.74rem',
              fontWeight: 600
            }}
          >
            <span>▭</span>
            <span>Rect</span>
          </button>

          {/* Circle */}
          <button
            type="button"
            title="Circle (C)"
            onClick={() => setActiveTool('circle')}
            style={{
              padding: '6px 10px',
              borderRadius: '6px',
              border: activeTool === 'circle' ? 'none' : '1px solid var(--border-color)',
              backgroundColor: activeTool === 'circle' ? 'var(--accent-color)' : 'var(--bg-tertiary)',
              color: activeTool === 'circle' ? 'var(--accent-text)' : 'var(--text-primary)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '0.74rem',
              fontWeight: 600
            }}
          >
            <span>◯</span>
            <span>Circle</span>
          </button>

          {/* Line */}
          <button
            type="button"
            title="Line (L)"
            onClick={() => setActiveTool('line')}
            style={{
              padding: '6px 10px',
              borderRadius: '6px',
              border: activeTool === 'line' ? 'none' : '1px solid var(--border-color)',
              backgroundColor: activeTool === 'line' ? 'var(--accent-color)' : 'var(--bg-tertiary)',
              color: activeTool === 'line' ? 'var(--accent-text)' : 'var(--text-primary)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '0.74rem',
              fontWeight: 600
            }}
          >
            <span>―</span>
            <span>Line</span>
          </button>

          {/* Arrow */}
          <button
            type="button"
            title="Arrow (A)"
            onClick={() => setActiveTool('arrow')}
            style={{
              padding: '6px 10px',
              borderRadius: '6px',
              border: activeTool === 'arrow' ? 'none' : '1px solid var(--border-color)',
              backgroundColor: activeTool === 'arrow' ? 'var(--accent-color)' : 'var(--bg-tertiary)',
              color: activeTool === 'arrow' ? 'var(--accent-text)' : 'var(--text-primary)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '0.74rem',
              fontWeight: 600
            }}
          >
            <span>➔</span>
            <span>Arrow</span>
          </button>

          {/* Text Tool */}
          <button
            type="button"
            title="Text Note (T)"
            onClick={() => setActiveTool('text')}
            style={{
              padding: '6px 10px',
              borderRadius: '6px',
              border: activeTool === 'text' ? 'none' : '1px solid var(--border-color)',
              backgroundColor: activeTool === 'text' ? 'var(--accent-color)' : 'var(--bg-tertiary)',
              color: activeTool === 'text' ? 'var(--accent-text)' : 'var(--text-primary)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '0.74rem',
              fontWeight: 600
            }}
          >
            <span>T</span>
            <span>Text</span>
          </button>

          {/* Sticky Note Tool */}
          <button
            type="button"
            title="Sticky Note (S)"
            onClick={() => setActiveTool('sticky')}
            style={{
              padding: '6px 10px',
              borderRadius: '6px',
              border: activeTool === 'sticky' ? 'none' : '1px solid var(--border-color)',
              backgroundColor: activeTool === 'sticky' ? '#eab308' : 'var(--bg-tertiary)',
              color: activeTool === 'sticky' ? '#1C1C1C' : 'var(--text-primary)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '0.74rem',
              fontWeight: 700
            }}
          >
            <span>📌</span>
            <span>Sticky</span>
          </button>

          {/* Eraser Tool */}
          <button
            type="button"
            title="Eraser (E)"
            onClick={() => setActiveTool('eraser')}
            style={{
              padding: '6px 10px',
              borderRadius: '6px',
              border: activeTool === 'eraser' ? 'none' : '1px solid var(--border-color)',
              backgroundColor: activeTool === 'eraser' ? '#ef4444' : 'var(--bg-tertiary)',
              color: activeTool === 'eraser' ? '#ffffff' : 'var(--text-primary)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '0.74rem',
              fontWeight: 600
            }}
          >
            <span>🧹</span>
            <span>Eraser</span>
          </button>
        </div>

        {/* Center / Color & Stroke Width Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          {/* Color Presets */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            {COLOR_PRESETS.map((color) => (
              <button
                key={color}
                type="button"
                onClick={() => setSelectedColor(color)}
                style={{
                  width: '18px',
                  height: '18px',
                  borderRadius: '50%',
                  backgroundColor: color,
                  border: selectedColor === color ? '2px solid var(--text-primary)' : '1px solid var(--border-strong)',
                  cursor: 'pointer',
                  transform: selectedColor === color ? 'scale(1.2)' : 'scale(1)',
                  transition: 'all 0.15s ease'
                }}
              />
            ))}
            {/* Custom Color Input */}
            <input
              type="color"
              value={selectedColor}
              onChange={(e) => setSelectedColor(e.target.value)}
              title="Custom Color"
              style={{
                width: '22px',
                height: '22px',
                padding: 0,
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer',
                background: 'transparent'
              }}
            />
          </div>

          {/* Stroke Width Pills */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              backgroundColor: 'var(--bg-tertiary)',
              border: '1px solid var(--border-color)',
              borderRadius: '6px',
              padding: '2px 4px',
              gap: '3px'
            }}
          >
            {STROKE_WIDTHS.map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setStrokeWidth(w)}
                style={{
                  padding: '3px 6px',
                  backgroundColor: strokeWidth === w ? 'var(--accent-color)' : 'transparent',
                  color: strokeWidth === w ? 'var(--accent-text)' : 'var(--text-secondary)',
                  border: 'none',
                  borderRadius: '4px',
                  fontSize: '0.68rem',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                {w}px
              </button>
            ))}
          </div>
        </div>

        {/* Right / Undo, Redo, Delete, Clear, Exports, Modal Toggle */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          {/* Undo */}
          <button
            type="button"
            title="Undo (Ctrl+Z)"
            disabled={!canUndo}
            onClick={handleUndo}
            style={{
              padding: '5px 8px',
              borderRadius: '4px',
              border: '1px solid var(--border-color)',
              backgroundColor: 'var(--bg-tertiary)',
              color: canUndo ? 'var(--text-primary)' : 'var(--text-muted)',
              opacity: canUndo ? 1 : 0.45,
              cursor: canUndo ? 'pointer' : 'not-allowed',
              fontSize: '0.74rem'
            }}
          >
            ↩ Undo
          </button>

          {/* Redo */}
          <button
            type="button"
            title="Redo (Ctrl+Y)"
            disabled={!canRedo}
            onClick={handleRedo}
            style={{
              padding: '5px 8px',
              borderRadius: '4px',
              border: '1px solid var(--border-color)',
              backgroundColor: 'var(--bg-tertiary)',
              color: canRedo ? 'var(--text-primary)' : 'var(--text-muted)',
              opacity: canRedo ? 1 : 0.45,
              cursor: canRedo ? 'pointer' : 'not-allowed',
              fontSize: '0.74rem'
            }}
          >
            ↪ Redo
          </button>

          {/* Delete Selected */}
          {activeObjectSelected && (
            <button
              type="button"
              title="Delete Selected Object"
              onClick={handleDeleteSelected}
              style={{
                padding: '5px 8px',
                borderRadius: '4px',
                border: '1px solid var(--badge-error-border)',
                backgroundColor: 'var(--badge-error-bg)',
                color: 'var(--badge-error-text)',
                cursor: 'pointer',
                fontSize: '0.74rem',
                fontWeight: 600
              }}
            >
              🗑️ Delete
            </button>
          )}

          {/* Clear Canvas */}
          <button
            type="button"
            title="Clear Entire Canvas"
            onClick={handleClearCanvas}
            style={{
              padding: '5px 8px',
              borderRadius: '4px',
              border: '1px solid var(--badge-error-border)',
              backgroundColor: 'var(--badge-error-bg)',
              color: 'var(--badge-error-text)',
              cursor: 'pointer',
              fontSize: '0.74rem'
            }}
          >
            Clear
          </button>

          {/* Export PNG */}
          <button
            type="button"
            title="Export as PNG Image"
            onClick={handleExportPNG}
            style={{
              padding: '5px 8px',
              borderRadius: '4px',
              border: '1px solid var(--border-color)',
              backgroundColor: 'var(--bg-tertiary)',
              color: 'var(--text-primary)',
              cursor: 'pointer',
              fontSize: '0.74rem'
            }}
          >
            🖼️ PNG
          </button>

          {/* Export PDF */}
          <button
            type="button"
            title="Export as PDF Document"
            onClick={handleExportPDF}
            style={{
              padding: '5px 8px',
              borderRadius: '4px',
              border: '1px solid var(--border-color)',
              backgroundColor: 'var(--bg-tertiary)',
              color: 'var(--text-primary)',
              cursor: 'pointer',
              fontSize: '0.74rem'
            }}
          >
            📄 PDF
          </button>

          {/* Expand / Minimize Toggle */}
          {onToggleExpand && (
            <button
              type="button"
              title={isExpanded ? 'Minimize Whiteboard' : 'Expand to Fullscreen Modal'}
              onClick={onToggleExpand}
              style={{
                padding: '5px 8px',
                borderRadius: '4px',
                border: '1px solid var(--accent-color)',
                backgroundColor: 'var(--accent-light)',
                color: 'var(--accent-color)',
                cursor: 'pointer',
                fontSize: '0.74rem',
                fontWeight: 600
              }}
            >
              {isExpanded ? '❐ Minimize' : '⛶ Expand'}
            </button>
          )}

          {/* Modal Close Button */}
          {onClose && (
            <button
              type="button"
              title="Close Whiteboard"
              onClick={onClose}
              style={{
                padding: '5px 8px',
                borderRadius: '4px',
                border: '1px solid var(--border-color)',
                backgroundColor: 'var(--bg-tertiary)',
                color: 'var(--text-primary)',
                cursor: 'pointer',
                fontSize: '0.78rem',
                fontWeight: 700
              }}
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Peer Sync Notification Banner */}
      {peerSyncNotice && (
        <div
          style={{
            position: 'absolute',
            top: '52px',
            right: '18px',
            padding: '6px 12px',
            backgroundColor: 'var(--glass-bg)',
            border: '1px solid var(--accent-color)',
            borderRadius: '6px',
            fontSize: '0.74rem',
            color: 'var(--text-primary)',
            backdropFilter: 'blur(6px)',
            boxShadow: 'var(--shadow-dropdown)',
            zIndex: 20,
            display: 'flex',
            alignItems: 'center',
            gap: '6px'
          }}
        >
          <span>{peerSyncNotice}</span>
        </div>
      )}

      {/* Main Fabric Canvas Wrapper */}
      <div
        style={{
          flex: 1,
          width: '100%',
          height: '100%',
          position: 'relative',
          overflow: 'hidden'
        }}
      >
        <canvas ref={canvasElementRef} />
      </div>

      {/* Bottom Status Footer */}
      <div
        style={{
          padding: '4px 12px',
          backgroundColor: 'var(--bg-secondary)',
          borderTop: '1px solid var(--border-color)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: '0.68rem',
          color: 'var(--text-secondary)',
          zIndex: 10
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span
            style={{
              width: '6px',
              height: '6px',
              borderRadius: '50%',
              backgroundColor: isConnected ? '#10b981' : '#f59e0b',
              boxShadow: isConnected ? '0 0 6px #10b981' : '0 0 6px #f59e0b'
            }}
          />
          <span>
            {isConnected ? `Synced in Session: ${sessionId}` : 'Connecting socket...'}
          </span>
          <span style={{ color: 'var(--border-strong)' }}>•</span>
          <span>Partner: {friendName}</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span>Tool: <strong style={{ color: 'var(--text-primary)' }}>{activeTool.toUpperCase()}</strong></span>
          <span>Color: <strong style={{ color: selectedColor }}>{selectedColor}</strong></span>
          <span>Stroke: <strong style={{ color: 'var(--text-primary)' }}>{strokeWidth}px</strong></span>
        </div>
      </div>
    </div>
  );
}
