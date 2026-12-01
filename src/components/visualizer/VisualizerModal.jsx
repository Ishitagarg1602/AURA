import React, { useState, useEffect, useCallback } from 'react';
import VisualizerPlaybackBar from './VisualizerPlaybackBar';
import SortingVisualizer from './SortingVisualizer';
import BstVisualizer from './BstVisualizer';
import GraphVisualizer from './GraphVisualizer';
import DijkstraVisualizer from './DijkstraVisualizer';
import DpTableVisualizer from './DpTableVisualizer';
import RecursionTreeVisualizer from './RecursionTreeVisualizer';
import {
  fetchBackendVisualTree,
  generateBubbleSortSteps,
  generateQuickSortSteps,
  generateBstSteps,
  generateDijkstraSteps,
  generateKnapsackDpSteps,
  generateGridUniquePathsSteps,
  generateFibonacciTreeSteps
} from './engine/visualizerEngine';

const CATEGORIES = [
  { id: 'sorting', label: '📊 Sorting' },
  { id: 'bst', label: '🌳 Binary Search Tree' },
  { id: 'graph', label: '🕸️ Graph (BFS/DFS)' },
  { id: 'dijkstra', label: '🧭 Dijkstra Path' },
  { id: 'dp', label: '🧮 Dynamic Programming' },
  { id: 'recursion', label: '🔁 Recursion Tree' }
];

export default function VisualizerModal({
  isOpen = false,
  onClose = () => {},
  initialCategory = 'sorting'
}) {
  const [activeCategory, setActiveCategory] = useState(initialCategory);
  const [currentVariant, setCurrentVariant] = useState('bubble');
  const [visualState, setVisualState] = useState(null);
  const [currentStep, setCurrentStep] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [isLoading, setIsLoading] = useState(false);
  const [inputError, setInputError] = useState(null);

  // Category-specific input controls
  const [sortingInput, setSortingInput] = useState('38, 27, 43, 3, 9, 82, 10');
  const [bstAction, setBstAction] = useState('insert');
  const [bstTarget, setBstTarget] = useState(45);
  const [graphMode, setGraphMode] = useState('BFS');
  const [dijkstraStart, setDijkstraStart] = useState('A');
  const [dpType, setDpType] = useState('knapsack');
  const [recursionN, setRecursionN] = useState(4);

  // Load visualization data
  const loadVisualization = useCallback(async (cat, variant) => {
    setIsLoading(true);
    setInputError(null);
    setIsPlaying(false);
    setCurrentStep(0);

    try {
      if (cat === 'sorting') {
        const raw = sortingInput.split(',').map((s) => Number(s.trim())).filter((n) => !isNaN(n));
        if (raw.length < 2) {
          throw new Error('Please enter at least 2 comma-separated numbers for sorting.');
        }

        if (variant === 'merge_backend') {
          const backendData = await fetchBackendVisualTree('sort', raw);
          if (backendData && backendData.steps) {
            setVisualState(backendData);
          } else {
            // Fallback to client bubble
            setVisualState(generateBubbleSortSteps(raw));
          }
        } else if (variant === 'quick') {
          setVisualState(generateQuickSortSteps(raw));
        } else {
          setVisualState(generateBubbleSortSteps(raw));
        }
      } else if (cat === 'bst') {
        const targetVal = Number(bstTarget);
        if (isNaN(targetVal)) {
          throw new Error('Please enter a valid numeric target for BST.');
        }
        setVisualState(generateBstSteps([50, 30, 70, 20, 40, 60, 80], bstAction, targetVal));
      } else if (cat === 'graph') {
        // Fetch from backend POST /api/aura/visualizer
        const query = graphMode === 'BFS' ? 'bfs' : 'dfs';
        const backendData = await fetchBackendVisualTree(query);
        if (backendData && backendData.steps) {
          setVisualState(backendData);
        } else {
          // Client deterministic fallback
          setVisualState({
            algorithm: graphMode === 'BFS' ? 'Breadth-First Search (BFS)' : 'Depth-First Search (DFS)',
            category: 'graph',
            source: 'client',
            steps: [
              {
                stepIndex: 0,
                description: `Initialized ${graphMode} graph traversal at node A.`,
                activeNodes: ['A'],
                visitedNodes: ['A'],
                frontier: ['B', 'C']
              }
            ]
          });
        }
      } else if (cat === 'dijkstra') {
        setVisualState(generateDijkstraSteps(dijkstraStart));
      } else if (cat === 'dp') {
        if (dpType === 'knapsack') {
          setVisualState(generateKnapsackDpSteps());
        } else {
          setVisualState(generateGridUniquePathsSteps(3, 4));
        }
      } else if (cat === 'recursion') {
        const n = Math.min(5, Math.max(2, Number(recursionN) || 4));
        setVisualState(generateFibonacciTreeSteps(n));
      }
    } catch (err) {
      setInputError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, [sortingInput, bstAction, bstTarget, graphMode, dijkstraStart, dpType, recursionN]);

  // Load when category or modal open changes
  useEffect(() => {
    if (isOpen) {
      loadVisualization(activeCategory, currentVariant);
    } else {
      setIsPlaying(false);
    }
  }, [isOpen, activeCategory, currentVariant, loadVisualization]);

  if (!isOpen) return null;

  const totalSteps = visualState?.steps?.length || 1;
  const activeStepData = visualState?.steps?.[currentStep] || visualState?.steps?.[0] || null;

  const handleCategorySwitch = (catId) => {
    setActiveCategory(catId);
    if (catId === 'sorting') setCurrentVariant('bubble');
    else if (catId === 'graph') setCurrentVariant('bfs');
    else if (catId === 'dp') setCurrentVariant('knapsack');
    else setCurrentVariant('default');
  };

  const handleRandomizeArray = () => {
    const randomArr = Array.from({ length: 7 }, () => Math.floor(Math.random() * 85) + 5);
    setSortingInput(randomArr.join(', '));
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Graphical Learning UI"
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.75)',
        backdropFilter: 'blur(8px)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
        animation: 'aura-fade-in 0.2s ease'
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setIsPlaying(false);
          onClose();
        }
      }}
    >
      <div
        style={{
          width: '94vw',
          maxWidth: '1080px',
          height: '88vh',
          backgroundColor: 'var(--bg-primary)',
          borderRadius: '16px',
          border: '1px solid var(--border-color)',
          boxShadow: 'var(--shadow-modal)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div
          style={{
            padding: '12px 20px',
            backgroundColor: 'var(--bg-secondary)',
            borderBottom: '1px solid var(--border-color)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            flexWrap: 'wrap'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                background: 'var(--aura-gradient)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#fff',
                fontSize: '1rem',
                boxShadow: 'var(--aura-glow)'
              }}
            >
              📊
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h2 style={{ fontSize: '1.05rem', fontWeight: 800, margin: 0 }} className="aura-gradient-text">
                  Graphical Learning Lab
                </h2>
                <span
                  style={{
                    fontSize: '0.66rem',
                    padding: '2px 7px',
                    borderRadius: '10px',
                    backgroundColor: visualState?.source === 'backend' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(99, 102, 241, 0.15)',
                    color: visualState?.source === 'backend' ? '#34d399' : 'var(--accent-color)',
                    border: `1px solid ${visualState?.source === 'backend' ? 'rgba(16, 185, 129, 0.3)' : 'rgba(99, 102, 241, 0.3)'}`,
                    fontWeight: 700
                  }}
                >
                  {visualState?.source === 'backend' ? '🟢 Backend Engine' : '⚡ Deterministic Client'}
                </span>
              </div>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                Step-by-step interactive algorithm state visualizer
              </span>
            </div>
          </div>

          {/* Close Modal Button */}
          <button
            onClick={() => {
              setIsPlaying(false);
              onClose();
            }}
            aria-label="Close Visualizer"
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--text-muted)',
              fontSize: '1.2rem',
              cursor: 'pointer',
              padding: '4px 8px',
              borderRadius: '6px'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.color = 'var(--text-primary)';
              e.currentTarget.style.backgroundColor = 'var(--bg-tertiary)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.color = 'var(--text-muted)';
              e.currentTarget.style.backgroundColor = 'transparent';
            }}
          >
            ✕
          </button>
        </div>

        {/* Categories Tab Strip */}
        <div
          style={{
            display: 'flex',
            backgroundColor: 'var(--bg-tertiary)',
            borderBottom: '1px solid var(--border-color)',
            padding: '4px 14px',
            gap: '4px',
            overflowX: 'auto'
          }}
        >
          {CATEGORIES.map((cat) => {
            const isCatActive = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                onClick={() => handleCategorySwitch(cat.id)}
                style={{
                  padding: '7px 12px',
                  borderRadius: '6px',
                  border: 'none',
                  backgroundColor: isCatActive ? 'var(--accent-color)' : 'transparent',
                  color: isCatActive ? '#ffffff' : 'var(--text-secondary)',
                  fontSize: '0.78rem',
                  fontWeight: isCatActive ? 700 : 500,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  boxShadow: isCatActive ? '0 2px 8px rgba(99, 102, 241, 0.35)' : 'none',
                  transition: 'all 0.15s ease'
                }}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {/* Interactive Controls & Input Bar */}
        <div
          style={{
            padding: '10px 18px',
            backgroundColor: 'var(--bg-secondary)',
            borderBottom: '1px solid var(--border-color)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            flexWrap: 'wrap'
          }}
        >
          {/* Dynamic Inputs according to active category */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, flexWrap: 'wrap' }}>
            {/* Sorting Inputs */}
            {activeCategory === 'sorting' && (
              <>
                <select
                  value={currentVariant}
                  onChange={(e) => setCurrentVariant(e.target.value)}
                  style={{
                    padding: '5px 8px',
                    borderRadius: '6px',
                    backgroundColor: 'var(--bg-tertiary)',
                    border: '1px solid var(--border-color)',
                    color: 'var(--text-primary)',
                    fontSize: '0.76rem',
                    fontWeight: 600,
                    outline: 'none'
                  }}
                >
                  <option value="bubble">Bubble Sort</option>
                  <option value="quick">Quick Sort</option>
                  <option value="merge_backend">Merge Sort (Backend Engine)</option>
                </select>

                <input
                  type="text"
                  value={sortingInput}
                  onChange={(e) => setSortingInput(e.target.value)}
                  placeholder="e.g. 38, 27, 43, 3, 9, 82, 10"
                  style={{
                    padding: '5px 10px',
                    borderRadius: '6px',
                    backgroundColor: 'var(--bg-tertiary)',
                    border: '1px solid var(--border-color)',
                    color: 'var(--text-primary)',
                    fontSize: '0.76rem',
                    fontFamily: 'monospace',
                    minWidth: '220px',
                    outline: 'none'
                  }}
                />

                <button
                  onClick={handleRandomizeArray}
                  title="Generate random array"
                  style={{
                    padding: '5px 10px',
                    borderRadius: '6px',
                    backgroundColor: 'var(--bg-tertiary)',
                    border: '1px solid var(--border-color)',
                    color: 'var(--text-secondary)',
                    fontSize: '0.74rem',
                    cursor: 'pointer'
                  }}
                >
                  🎲 Randomize
                </button>
              </>
            )}

            {/* BST Inputs */}
            {activeCategory === 'bst' && (
              <>
                <select
                  value={bstAction}
                  onChange={(e) => setBstAction(e.target.value)}
                  style={{
                    padding: '5px 8px',
                    borderRadius: '6px',
                    backgroundColor: 'var(--bg-tertiary)',
                    border: '1px solid var(--border-color)',
                    color: 'var(--text-primary)',
                    fontSize: '0.76rem',
                    fontWeight: 600,
                    outline: 'none'
                  }}
                >
                  <option value="insert">Insert Node</option>
                  <option value="search">Search Target Key</option>
                </select>

                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Target:</span>
                  <input
                    type="number"
                    value={bstTarget}
                    onChange={(e) => setBstTarget(e.target.value)}
                    style={{
                      width: '70px',
                      padding: '5px 8px',
                      borderRadius: '6px',
                      backgroundColor: 'var(--bg-tertiary)',
                      border: '1px solid var(--border-color)',
                      color: 'var(--text-primary)',
                      fontSize: '0.76rem',
                      outline: 'none'
                    }}
                  />
                </div>
              </>
            )}

            {/* Graph Inputs */}
            {activeCategory === 'graph' && (
              <>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>Traversal Mode:</span>
                <select
                  value={graphMode}
                  onChange={(e) => setGraphMode(e.target.value)}
                  style={{
                    padding: '5px 8px',
                    borderRadius: '6px',
                    backgroundColor: 'var(--bg-tertiary)',
                    border: '1px solid var(--border-color)',
                    color: 'var(--text-primary)',
                    fontSize: '0.76rem',
                    fontWeight: 600,
                    outline: 'none'
                  }}
                >
                  <option value="BFS">Breadth-First Search (BFS)</option>
                  <option value="DFS">Depth-First Search (DFS)</option>
                </select>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Source: Vertex A</span>
              </>
            )}

            {/* Dijkstra Inputs */}
            {activeCategory === 'dijkstra' && (
              <>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>Source Vertex:</span>
                <select
                  value={dijkstraStart}
                  onChange={(e) => setDijkstraStart(e.target.value)}
                  style={{
                    padding: '5px 8px',
                    borderRadius: '6px',
                    backgroundColor: 'var(--bg-tertiary)',
                    border: '1px solid var(--border-color)',
                    color: 'var(--text-primary)',
                    fontSize: '0.76rem',
                    fontWeight: 600,
                    outline: 'none'
                  }}
                >
                  {['A', 'B', 'C', 'D', 'E', 'F'].map((v) => (
                    <option key={v} value={v}>Vertex {v}</option>
                  ))}
                </select>
              </>
            )}

            {/* DP Inputs */}
            {activeCategory === 'dp' && (
              <>
                <select
                  value={dpType}
                  onChange={(e) => setDpType(e.target.value)}
                  style={{
                    padding: '5px 8px',
                    borderRadius: '6px',
                    backgroundColor: 'var(--bg-tertiary)',
                    border: '1px solid var(--border-color)',
                    color: 'var(--text-primary)',
                    fontSize: '0.76rem',
                    fontWeight: 600,
                    outline: 'none'
                  }}
                >
                  <option value="knapsack">0/1 Knapsack Problem (Capacity = 5)</option>
                  <option value="grid">Grid Unique Paths (3 × 4)</option>
                </select>
              </>
            )}

            {/* Recursion Inputs */}
            {activeCategory === 'recursion' && (
              <>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>Input n:</span>
                <select
                  value={recursionN}
                  onChange={(e) => setRecursionN(Number(e.target.value))}
                  style={{
                    padding: '5px 8px',
                    borderRadius: '6px',
                    backgroundColor: 'var(--bg-tertiary)',
                    border: '1px solid var(--border-color)',
                    color: 'var(--text-primary)',
                    fontSize: '0.76rem',
                    fontWeight: 600,
                    outline: 'none'
                  }}
                >
                  <option value={3}>fib(3)</option>
                  <option value={4}>fib(4)</option>
                  <option value={5}>fib(5)</option>
                </select>
              </>
            )}

            {/* Apply & Visualize Button */}
            <button
              onClick={() => loadVisualization(activeCategory, currentVariant)}
              disabled={isLoading}
              style={{
                padding: '5px 14px',
                borderRadius: '6px',
                backgroundColor: 'var(--accent-color)',
                border: 'none',
                color: '#ffffff',
                fontSize: '0.76rem',
                fontWeight: 700,
                cursor: isLoading ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                boxShadow: 'var(--aura-glow)',
                transition: 'all 0.15s ease'
              }}
            >
              <span>{isLoading ? '⏳' : '⚡'}</span>
              <span>{isLoading ? 'Computing...' : 'Apply & Visualize'}</span>
            </button>
          </div>

          {/* Current Algorithm Name */}
          <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            {visualState?.algorithm || 'Algorithm'}
          </div>
        </div>

        {/* Error Notification */}
        {inputError && (
          <div
            style={{
              padding: '8px 18px',
              backgroundColor: 'var(--badge-error-bg)',
              borderBottom: '1px solid var(--badge-error-border)',
              color: 'var(--badge-error-text)',
              fontSize: '0.78rem',
              fontWeight: 600
            }}
          >
            ⚠️ {inputError}
          </div>
        )}

        {/* Step Narration Banner */}
        <div
          style={{
            padding: '10px 18px',
            backgroundColor: 'rgba(99, 102, 241, 0.08)',
            borderBottom: '1px solid rgba(99, 102, 241, 0.2)',
            display: 'flex',
            alignItems: 'center',
            gap: '12px'
          }}
        >
          <span
            style={{
              padding: '3px 8px',
              borderRadius: '4px',
              backgroundColor: 'var(--accent-color)',
              color: '#ffffff',
              fontSize: '0.7rem',
              fontWeight: 800,
              letterSpacing: '0.5px',
              flexShrink: 0
            }}
          >
            STEP {currentStep + 1}
          </span>
          <span
            style={{
              fontSize: '0.82rem',
              color: 'var(--text-primary)',
              lineHeight: 1.4,
              fontFamily: "'Plus Jakarta Sans', sans-serif"
            }}
          >
            {activeStepData?.description || 'Select an algorithm to begin visualization trace.'}
          </span>
        </div>

        {/* Main Canvas Viewport */}
        <div
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: 'auto',
            backgroundColor: 'var(--bg-primary)',
            position: 'relative'
          }}
        >
          {activeCategory === 'sorting' && (
            <SortingVisualizer stepData={activeStepData} />
          )}

          {activeCategory === 'bst' && (
            <BstVisualizer stepData={activeStepData} />
          )}

          {activeCategory === 'graph' && (
            <GraphVisualizer stepData={activeStepData} mode={graphMode} />
          )}

          {activeCategory === 'dijkstra' && (
            <DijkstraVisualizer stepData={activeStepData} />
          )}

          {activeCategory === 'dp' && (
            <DpTableVisualizer
              stepData={activeStepData}
              items={visualState?.items}
              capacity={visualState?.capacity}
            />
          )}

          {activeCategory === 'recursion' && (
            <RecursionTreeVisualizer
              stepData={activeStepData}
              nodes={visualState?.nodes}
              edges={visualState?.edges}
            />
          )}
        </div>

        {/* Playback Control Bar at Bottom */}
        <VisualizerPlaybackBar
          currentStep={currentStep}
          totalSteps={totalSteps}
          isPlaying={isPlaying}
          onPlayPause={setIsPlaying}
          onNextStep={() => setCurrentStep((prev) => Math.min(prev + 1, totalSteps - 1))}
          onPrevStep={() => setCurrentStep((prev) => Math.max(prev - 1, 0))}
          onRestart={() => setCurrentStep(0)}
          onStepChange={setCurrentStep}
          speed={speed}
          onSpeedChange={setSpeed}
        />
      </div>
    </div>
  );
}
