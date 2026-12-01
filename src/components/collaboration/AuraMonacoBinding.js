/**
 * AuraMonacoBinding: Conflict-Free Real-Time Monaco Binding for Yjs
 * Features bidirectional CRDT editing with mutex, distinct remote cursors,
 * name tags, and remote selection highlighting.
 */

import * as Y from 'yjs';

function createMutex() {
  let token = true;
  return (fn) => {
    if (token) {
      token = false;
      try {
        fn();
      } finally {
        token = true;
      }
    }
  };
}

export class AuraMonacoBinding {
  /**
   * @param {Y.Text} ytext
   * @param {object} editor Monaco Editor instance
   * @param {object} monaco Monaco API
   * @param {object} awareness Yjs Awareness
   */
  constructor(ytext, editor, monaco, awareness = null) {
    this.ytext = ytext;
    this.editor = editor;
    this.monaco = monaco;
    this.awareness = awareness;
    this.doc = ytext.doc;
    this.monacoModel = editor.getModel();
    this.mux = createMutex();

    this._decorations = [];
    this._styleElement = null;
    this._injectedClients = new Set();

    // 1. Initial Document Synchronization
    this.mux(() => {
      const ytextValue = this.ytext.toString();
      const editorValue = this.monacoModel.getValue();

      if (ytextValue.length > 0) {
        // Yjs doc already has remote content -> sync to editor
        if (editorValue !== ytextValue) {
          this.monacoModel.setValue(ytextValue);
        }
      } else if (editorValue.length > 0) {
        // Yjs doc is empty, editor has starter code -> initialize Yjs doc
        this.doc.transact(() => {
          this.ytext.insert(0, editorValue);
        }, this);
      }
    });

    // 2. Yjs -> Monaco Synchronization
    this._ytextObserver = (event) => {
      this.mux(() => {
        let index = 0;
        event.delta.forEach((op) => {
          if (op.retain !== undefined) {
            index += op.retain;
          } else if (op.insert !== undefined) {
            const pos = this.monacoModel.getPositionAt(index);
            const range = new this.monaco.Range(pos.lineNumber, pos.column, pos.lineNumber, pos.column);
            this.monacoModel.applyEdits([{ range, text: op.insert }]);
            index += op.insert.length;
          } else if (op.delete !== undefined) {
            const startPos = this.monacoModel.getPositionAt(index);
            const endPos = this.monacoModel.getPositionAt(index + op.delete);
            const range = new this.monaco.Range(startPos.lineNumber, startPos.column, endPos.lineNumber, endPos.column);
            this.monacoModel.applyEdits([{ range, text: '' }]);
          }
        });
      });
      this.renderRemoteCursors();
    };
    this.ytext.observe(this._ytextObserver);

    // 3. Monaco -> Yjs Synchronization
    this._monacoContentListener = this.monacoModel.onDidChangeContent((event) => {
      this.mux(() => {
        this.doc.transact(() => {
          const sorted = [...event.changes].sort((a, b) => b.rangeOffset - a.rangeOffset);
          sorted.forEach((change) => {
            this.ytext.delete(change.rangeOffset, change.rangeLength);
            this.ytext.insert(change.rangeOffset, change.text);
          });
        }, this);
      });
    });

    // 4. Awareness: Local Cursor/Selection Tracking
    if (this.awareness) {
      this._monacoCursorListener = this.editor.onDidChangeCursorSelection(() => {
        if (!this.monacoModel || this.editor.getModel() !== this.monacoModel) return;
        const sel = this.editor.getSelection();
        if (!sel) return;

        let anchorOffset = this.monacoModel.getOffsetAt(sel.getStartPosition());
        let headOffset = this.monacoModel.getOffsetAt(sel.getEndPosition());

        if (sel.getDirection() === this.monaco.SelectionDirection.RTL) {
          const temp = anchorOffset;
          anchorOffset = headOffset;
          headOffset = temp;
        }

        this.awareness.setLocalStateField('selection', {
          anchor: Y.createRelativePositionFromTypeIndex(this.ytext, anchorOffset),
          head: Y.createRelativePositionFromTypeIndex(this.ytext, headOffset)
        });
      });

      this._awarenessChangeListener = () => {
        this.renderRemoteCursors();
      };
      this.awareness.on('change', this._awarenessChangeListener);
    }

    // Initialize style element for remote cursor dynamic styles
    this._styleElement = document.createElement('style');
    this._styleElement.setAttribute('data-yjs-remote-cursors', 'true');
    document.head.appendChild(this._styleElement);
  }

  /**
   * Render Remote Peer Cursors, Selections & Name Badges
   */
  renderRemoteCursors() {
    if (!this.awareness || !this.editor || !this.monacoModel) return;

    const newDecorations = [];
    const clientStyles = [];

    this.awareness.getStates().forEach((state, clientID) => {
      if (clientID === this.doc.clientID || !state.selection) return;

      const { anchor, head } = state.selection;
      if (!anchor || !head) return;

      const anchorAbs = Y.createAbsolutePositionFromRelativePosition(anchor, this.doc);
      const headAbs = Y.createAbsolutePositionFromRelativePosition(head, this.doc);

      if (
        anchorAbs &&
        headAbs &&
        anchorAbs.type === this.ytext &&
        headAbs.type === this.ytext
      ) {
        const isCollapsed = anchorAbs.index === headAbs.index;
        const startOffset = Math.min(anchorAbs.index, headAbs.index);
        const endOffset = Math.max(anchorAbs.index, headAbs.index);

        const startPos = this.monacoModel.getPositionAt(startOffset);
        const endPos = this.monacoModel.getPositionAt(endOffset);

        const userName = (state.user?.name || `Peer #${clientID}`).replace(/"/g, '\\"');
        const userColor = state.user?.color || '#10b981';

        // Inject dynamic CSS class for this client if needed
        clientStyles.push(`
          .yRemoteSelection-${clientID} {
            background-color: ${userColor}33 !important;
            border-radius: 2px;
          }
          .yRemoteCursor-${clientID} {
            border-left: 2px solid ${userColor} !important;
            position: relative !important;
            margin-left: -1px;
            z-index: 100;
          }
          .yRemoteCursor-${clientID}::before {
            content: "${userName}";
            position: absolute;
            top: -16px;
            left: -2px;
            background-color: ${userColor};
            color: #ffffff;
            font-size: 10px;
            font-weight: 700;
            font-family: Inter, -apple-system, sans-serif;
            padding: 1px 5px;
            border-radius: 3px;
            white-space: nowrap;
            pointer-events: none;
            box-shadow: 0 2px 6px rgba(0, 0, 0, 0.4);
            opacity: 0.95;
            z-index: 1000;
          }
        `);

        if (isCollapsed) {
          // Point cursor
          newDecorations.push({
            range: new this.monaco.Range(startPos.lineNumber, startPos.column, startPos.lineNumber, startPos.column),
            options: {
              className: `yRemoteCursor-${clientID}`,
              hoverMessage: { value: `**${userName}** is editing here` }
            }
          });
        } else {
          // Selection range + cursor at head
          newDecorations.push({
            range: new this.monaco.Range(startPos.lineNumber, startPos.column, endPos.lineNumber, endPos.column),
            options: {
              className: `yRemoteSelection-${clientID}`
            }
          });
          newDecorations.push({
            range: new this.monaco.Range(endPos.lineNumber, endPos.column, endPos.lineNumber, endPos.column),
            options: {
              className: `yRemoteCursor-${clientID}`,
              hoverMessage: { value: `**${userName}** has selected this range` }
            }
          });
        }
      }
    });

    if (this._styleElement) {
      this._styleElement.textContent = clientStyles.join('\n');
    }

    this._decorations = this.editor.deltaDecorations(this._decorations, newDecorations);
  }

  destroy() {
    if (this._monacoContentListener) {
      this._monacoContentListener.dispose();
      this._monacoContentListener = null;
    }
    if (this._monacoCursorListener) {
      this._monacoCursorListener.dispose();
      this._monacoCursorListener = null;
    }
    if (this.ytext) {
      this.ytext.unobserve(this._ytextObserver);
    }
    if (this.awareness && this._awarenessChangeListener) {
      this.awareness.off('change', this._awarenessChangeListener);
    }
    if (this.editor && this._decorations.length > 0) {
      this.editor.deltaDecorations(this._decorations, []);
      this._decorations = [];
    }
    if (this._styleElement && this._styleElement.parentNode) {
      this._styleElement.parentNode.removeChild(this._styleElement);
      this._styleElement = null;
    }
  }
}
