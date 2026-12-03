import React, { useState, useEffect, useCallback } from 'react';
import HeaderNavbar from './components/common/HeaderNavbar';
import LeftSidebarNav from './components/common/LeftSidebarNav';
import WorkspaceLayout from './components/workspace/WorkspaceLayout';
import SubmissionHistoryModal from './components/workspace/SubmissionHistoryModal';
import SessionRequestModal from './components/aura/SessionRequestModal';
import IncomingCallModal from './components/aura/IncomingCallModal';
import AuthModal from './components/auth/AuthModal';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { useSocket } from './hooks/useSocket';
import { useWebRTC } from './hooks/useWebRTC';
import { useExecution } from './hooks/useExecution';
import { useAutoSave, getInitialCode, saveDraftLocally } from './hooks/useAutoSave';
import { useProactiveAlerts } from './hooks/useProactiveAlerts';
import { useHighlighter } from './hooks/useHighlighter';
import VisualizerModal from './components/visualizer/VisualizerModal';
import DashboardView from './components/dashboard/DashboardView';
import LeaderboardView from './components/leaderboard/LeaderboardView';
import AdminProblemManagerView from './components/admin/AdminProblemManagerView';

function MainCodingWorkspace() {
  const { user } = useAuth();

  // Top-Level Navigation View: 'workspace' | 'dashboard' | 'leaderboard' | 'admin'
  const [currentView, setCurrentView] = useState('workspace');

  const [theme, setTheme] = useState(() => {
    return localStorage.getItem('aura-theme') || 'dark';
  });

  const [language, setLanguage] = useState(() => {
    const stored = localStorage.getItem('aura_language');
    return (stored === 'JAVA' || stored === 'CPP') ? stored : 'JAVA';
  });

  const [selectedSlug, setSelectedSlug] = useState(() => {
    return localStorage.getItem('aura_problem_slug') || 'two-sum';
  });

  const [code, setCode] = useState(() => {
    const initSlug = localStorage.getItem('aura_problem_slug') || 'two-sum';
    const initLang = localStorage.getItem('aura_language') || 'JAVA';
    return getInitialCode(initSlug, initLang);
  });

  // AURA Panel Visibility (Docked to the right by default)
  const [isAuraOpen, setIsAuraOpen] = useState(true);

  // Auth Modal State
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);

  // Incoming Session Request State (Person 2 Socket Integration)
  const [incomingSessionRequest, setIncomingSessionRequest] = useState(null);

  // Problem API State
  const [problems, setProblems] = useState([]);
  const [problem, setProblem] = useState(null);
  const [isLoadingProblems, setIsLoadingProblems] = useState(true);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [problemError, setProblemError] = useState(null);

  // Execution Hook
  const { isRunning, isSubmitting, executionState, runCode, submitCode, clearExecution } = useExecution();

  // Submission History Modal State
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);

  // Graphical Learning UI Visualizer Modal State
  const [isVisualizerOpen, setIsVisualizerOpen] = useState(false);

  // Real-Time Socket Connection (Person 2 Engine)
  const socketHook = useSocket({
    userId: user?.userId || 'usr_saanvi',
    username: user?.fullName || 'Saanvi Gupta',
    autoConnect: true
  });

  // WebRTC Screen Sharing Hook (Person 2 Engine)
  const webRtcHook = useWebRTC({
    socket: socketHook.socket,
    sessionId: socketHook.activeSession?.sessionId,
    userId: user?.userId || 'usr_saanvi'
  });

  // Auto-Save Hook (1000ms debounce, disabled during active collaboration to protect personal draft)
  const { autoSaveStatus, saveNow } = useAutoSave({
    problemSlug: selectedSlug,
    language,
    code,
    delay: 1000,
    enabled: !socketHook.activeSession?.sessionId
  });

  // Track Socratic AI interaction turns
  const [aiTurnsUsed, setAiTurnsUsed] = useState(0);

  // Proactive Socratic Alerts Hook (Debounced AST + Socket.io)
  const { alerts, unresolvedCriticalAlerts, dismissAlert } = useProactiveAlerts({
    problemSlug: selectedSlug,
    language,
    code,
    socket: socketHook.socket
  });

  // Highlighter Pen Hook (Milestone 5)
  const highlighterHook = useHighlighter({
    problemSlug: selectedSlug,
    language,
    sessionId: socketHook.activeSession?.sessionId,
    userId: user?.userId || 'usr_saanvi',
    username: user?.fullName || 'Saanvi Gupta',
    socketHook
  });

  // Theme Sync
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('aura-theme', theme);
    } catch (e) {}
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  // Socket: Incoming Session Request Listener
  useEffect(() => {
    if (!socketHook.onIncomingRequest) return;
    const unsub = socketHook.onIncomingRequest((requestData) => {
      console.log('[MainWorkspace] Incoming collaboration request:', requestData);
      setIncomingSessionRequest(requestData);
    });
    return () => {
      if (typeof unsub === 'function') unsub();
    };
  }, [socketHook.onIncomingRequest]);

  // Socket: Auto-open AURA panel when session starts
  useEffect(() => {
    if (!socketHook.onSessionStarted) return;
    const unsub = socketHook.onSessionStarted((sessionData) => {
      console.log('[MainWorkspace] Session started:', sessionData);
      setIsAuraOpen(true);
      setIncomingSessionRequest(null);
    });
    return () => {
      if (typeof unsub === 'function') unsub();
    };
  }, [socketHook.onSessionStarted]);

  // Session Request Actions
  const handleAcceptSessionRequest = (requestId) => {
    socketHook.respondToSessionRequest(requestId, true);
    setIncomingSessionRequest(null);
    setIsAuraOpen(true);
  };

  const handleDeclineSessionRequest = (requestId) => {
    socketHook.respondToSessionRequest(requestId, false);
    setIncomingSessionRequest(null);
  };

  const handleCodeChange = (newCode) => {
    setCode(newCode);
  };

  const handleLanguageChange = (nextLang) => {
    if (nextLang === language) return;
    saveDraftLocally(selectedSlug, language, code);
    clearExecution();
    const nextCode = getInitialCode(selectedSlug, nextLang, problem);
    setLanguage(nextLang);
    setCode(nextCode);
    try {
      localStorage.setItem('aura_language', nextLang);
    } catch (e) {}
  };

  const handleSelectProblem = (nextSlug) => {
    if (nextSlug === selectedSlug) return;
    saveDraftLocally(selectedSlug, language, code);
    clearExecution();
    const nextCode = getInitialCode(nextSlug, language, null);
    setSelectedSlug(nextSlug);
    setCode(nextCode);
    try {
      localStorage.setItem('aura_problem_slug', nextSlug);
    } catch (e) {}
  };

  // 1. Fetch available problems list on initial load
  const fetchProblemsList = useCallback(async () => {
    try {
      setIsLoadingProblems(true);
      setProblemError(null);
      const res = await fetch('/api/problems');
      if (!res.ok) {
        throw new Error(`Failed to fetch problems (HTTP ${res.status})`);
      }
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        setProblems(json.data);
        const storedSlug = localStorage.getItem('aura_problem_slug');
        const slugExists = storedSlug && json.data.some((p) => p.slug === storedSlug || p.id === storedSlug);
        if (!slugExists && json.data.length > 0) {
          const fallback = json.data.some((p) => p.slug === 'two-sum') ? 'two-sum' : json.data[0].slug || json.data[0].id;
          setSelectedSlug(fallback);
          setCode(getInitialCode(fallback, language, null));
          try {
            localStorage.setItem('aura_problem_slug', fallback);
          } catch (e) {}
        }
      } else {
        throw new Error(json.error || 'Failed to parse problem dataset');
      }
    } catch (err) {
      setProblemError(err.message || 'Error connecting to problem service');
    } finally {
      setIsLoadingProblems(false);
    }
  }, [language]);

  useEffect(() => {
    fetchProblemsList();
  }, [fetchProblemsList]);

  // 2. Fetch full problem details whenever selectedSlug changes
  const fetchProblemDetails = useCallback(
    async (slug) => {
      if (!slug) return;
      try {
        setIsLoadingDetails(true);
        setProblemError(null);
        const res = await fetch(`/api/problems/${encodeURIComponent(slug)}`);
        const json = await res.json();
        if (res.ok && json.success && json.data) {
          setProblem(json.data);
          const initCode = getInitialCode(slug, language, json.data);
          setCode(initCode);
        } else {
          throw new Error(json.message || json.error || `Problem '${slug}' not found.`);
        }
      } catch (err) {
        setProblem(null);
        setProblemError(err.message || `Failed to load details for '${slug}'`);
      } finally {
        setIsLoadingDetails(false);
      }
    },
    [language]
  );

  useEffect(() => {
    if (selectedSlug) {
      fetchProblemDetails(selectedSlug);
    }
  }, [selectedSlug, fetchProblemDetails]);

  const handleRetryProblem = () => {
    if (problems.length === 0) {
      fetchProblemsList();
    } else if (selectedSlug) {
      fetchProblemDetails(selectedSlug);
    }
  };

  // 3. Run Code Handler
  const handleRunCode = () => {
    if (!selectedSlug || isRunning || isSubmitting) return;
    saveNow();
    runCode(selectedSlug, language, code);
  };

  // 4. Submit Code Handler
  const handleSubmitCode = () => {
    if (!selectedSlug || isRunning || isSubmitting) return;
    saveNow();
    submitCode(selectedSlug, language, code, {
      aiTurnsUsed,
      unresolvedCriticalAlerts
    });
  };

  // 5. Restore Code Handler from Submission History
  const handleRestoreCode = (restoredCode, restoredLanguage) => {
    if (restoredLanguage && (restoredLanguage === 'JAVA' || restoredLanguage === 'CPP')) {
      setLanguage(restoredLanguage);
      try {
        localStorage.setItem('aura_language', restoredLanguage);
      } catch (e) {}
    }
    const targetLang = restoredLanguage === 'JAVA' || restoredLanguage === 'CPP' ? restoredLanguage : language;
    setCode(restoredCode);
    saveDraftLocally(selectedSlug, targetLang, restoredCode);
    clearExecution();
    setIsHistoryOpen(false);
  };

  const handleChangeView = useCallback((view) => {
    setCurrentView(view);
    if (view === 'workspace') {
      setTimeout(() => window.dispatchEvent(new Event('resize')), 50);
    }
  }, []);

  const isAdminAuthorized = user?.role === 'Lead Architect' || user?.isAdmin || !user || user?.role?.includes('Admin');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden' }}>
      <HeaderNavbar
        isAuraOpen={isAuraOpen}
        onToggleAura={() => setIsAuraOpen((prev) => !prev)}
        onOpenAuthModal={() => setIsAuthModalOpen(true)}
        isSocketConnected={socketHook.isConnected}
        hasActiveSession={!!socketHook.activeSession}
        onChangeView={handleChangeView}
      />

      {/* Main Application Body: Slim Left Rail + Active View */}
      <div
        style={{
          flex: 1,
          display: 'flex',
          minHeight: 0,
          height: 'calc(100vh - 48px)',
          width: '100%',
          overflow: 'hidden'
        }}
      >
        <LeftSidebarNav
          currentView={currentView}
          onChangeView={handleChangeView}
          onOpenVisualizer={() => setIsVisualizerOpen(true)}
          isVisualizerOpen={isVisualizerOpen}
          isAdminAuthorized={isAdminAuthorized}
          theme={theme}
          onToggleTheme={toggleTheme}
        />

        <div
          style={{
            flex: 1,
            minWidth: 0,
            display: 'flex',
            flexDirection: 'column',
            height: '100%',
            overflow: 'hidden'
          }}
        >
          {/* 1. Main Workspace: Preserved in DOM via display toggle so Monaco, Yjs, WebRTC, AI stay alive */}
          <div
            style={{
              flex: 1,
              display: currentView === 'workspace' ? 'flex' : 'none',
              flexDirection: 'column',
              height: '100%',
              minWidth: 0,
              overflow: 'hidden'
            }}
          >
            <WorkspaceLayout
              problem={problem}
              problems={problems}
              selectedSlug={selectedSlug}
              onSelectProblem={handleSelectProblem}
              isLoadingProblem={isLoadingProblems || isLoadingDetails}
              problemError={problemError}
              onRetryProblem={handleRetryProblem}
              language={language}
              onLanguageChange={handleLanguageChange}
              code={code}
              onCodeChange={handleCodeChange}
              executionState={executionState}
              isRunning={isRunning}
              isSubmitting={isSubmitting}
              onRun={handleRunCode}
              onSubmit={handleSubmitCode}
              onOpenHistory={() => setIsHistoryOpen(true)}
              autoSaveStatus={autoSaveStatus}
              theme={theme}
              // AURA Integration Props
              isAuraOpen={isAuraOpen}
              onToggleAura={() => setIsAuraOpen((prev) => !prev)}
              socketHook={socketHook}
              webRtcHook={webRtcHook}
              incomingSessionRequest={incomingSessionRequest}
              onAcceptSessionRequest={handleAcceptSessionRequest}
              onDeclineSessionRequest={handleDeclineSessionRequest}
              alerts={alerts}
              onDismissAlert={dismissAlert}
              onAiTurnUsed={setAiTurnsUsed}
              highlighterHook={highlighterHook}
              user={user}
            />
          </div>

          {/* 2. Dashboard View */}
          {currentView === 'dashboard' && (
            <DashboardView
              user={user}
              onNavigateToWorkspace={() => handleChangeView('workspace')}
              selectedSlug={selectedSlug}
            />
          )}

          {/* 3. Leaderboard View */}
          {currentView === 'leaderboard' && (
            <LeaderboardView
              user={user}
              onNavigateToWorkspace={() => handleChangeView('workspace')}
            />
          )}

          {/* 4. Admin Problem Manager View */}
          {currentView === 'admin' && (
            <AdminProblemManagerView
              user={user}
              onNavigateToWorkspace={() => handleChangeView('workspace')}
            />
          )}
        </div>
      </div>
      <SubmissionHistoryModal
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        problemSlug={selectedSlug}
        problemTitle={problem?.title || selectedSlug}
        onRestoreCode={handleRestoreCode}
      />
      <IncomingCallModal
        incomingCall={webRtcHook.incomingCall}
        onAccept={() => {
          setIsAuraOpen(true);
          webRtcHook.acceptLiveCall();
        }}
        onDecline={() => {
          webRtcHook.declineLiveCall();
        }}
      />
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
      />
      <VisualizerModal
        isOpen={isVisualizerOpen}
        onClose={() => setIsVisualizerOpen(false)}
      />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <MainCodingWorkspace />
    </AuthProvider>
  );
}
