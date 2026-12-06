import React, { useState, useEffect, useCallback, useRef } from 'react';
import ActiveSessionHeader from './ActiveSessionHeader';
import VoiceMessageRecorder from './VoiceMessageRecorder';
import VoiceMessagePlayer from './VoiceMessagePlayer';
import ScreenShareViewer from './ScreenShareViewer';
import ChatGPTVoiceOrb from './ChatGPTVoiceOrb';
import CollaborativeScratchpad from './CollaborativeScratchpad';
import FriendChatPane from './FriendChatPane';
import CollaborativeWhiteboard from '../whiteboard/CollaborativeWhiteboard';
import WhiteboardModal from '../whiteboard/WhiteboardModal';
import { useAuth } from '../../hooks/useAuth';
import { soundEffects } from '../../utils/soundEffects';
import { getRealtimeHttpBase } from '../../utils/realtimeConfig';

export default function TalkWithFriendPane({
  problemSlug,
  problemTitle,
  socketHook,
  webRtcHook
}) {
  const { user } = useAuth();
  const currentUserId = user?.userId || 'guest_user';

  const {
    onlineUsers = [],
    activeSession,
    sendSessionRequest,
    endSession,
    sendVoiceMessageNotification,
    onVoiceReceived,
    onSessionDeclined,
    onChatReceived
  } = socketHook || {};

  const {
    isSharing = false,
    isReceiving = false,
    localStream = null,
    remoteStream = null,
    remoteFrameData = null,
    isCallActive = false,
    isCalling = false,
    isMuted = false,
    audioLevel = 0,
    error: rtcError = null,
    startScreenShare = () => {},
    stopScreenShare = () => {},
    startLiveCall = () => {},
    toggleMute = () => {},
    endLiveCall = () => {}
  } = webRtcHook || {};

  // Friends State
  const [friends, setFriends] = useState([]);
  const [incomingRequests, setIncomingRequests] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isLoadingFriends, setIsLoadingFriends] = useState(false);
  const [friendError, setFriendError] = useState(null);
  const [addFriendInput, setAddFriendInput] = useState('');
  const [isAddingFriend, setIsAddingFriend] = useState(false);

  // Outgoing Session Request Pending State
  const [pendingFriendId, setPendingFriendId] = useState(null);
  const [declineNotice, setDeclineNotice] = useState(null);

  // Active Session Sub-tab: 'call' | 'voice' | 'screen' | 'whiteboard' | 'scratchpad'
  const [activeTab, setActiveTab] = useState('call');
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [isWhiteboardModalOpen, setIsWhiteboardModalOpen] = useState(false);

  // Voice Messages History State
  const [voiceMessages, setVoiceMessages] = useState([]);
  const voiceFeedEndRef = useRef(null);

  // Auto-switch tab to 'call' if call starts
  useEffect(() => {
    if (isCallActive || isCalling) {
      setActiveTab('call');
    }
  }, [isCallActive, isCalling]);

  // Auto-switch tab to 'screen' if remote screen share starts
  useEffect(() => {
    if (isReceiving) {
      setActiveTab('screen');
      soundEffects.playMessagePop();
    }
  }, [isReceiving]);

  // 1. Fetch Friends & Incoming Requests from REST API (routed to HF backend on Vercel)
  const fetchFriends = useCallback(async () => {
    try {
      setIsLoadingFriends(true);
      setFriendError(null);
      const res = await fetch(`${getRealtimeHttpBase()}/api/friends?userId=${encodeURIComponent(currentUserId)}`);
      const data = await res.json();
      if (res.ok && data.success && Array.isArray(data.friends)) {
        setFriends(data.friends);
        setIncomingRequests(Array.isArray(data.incomingRequests) ? data.incomingRequests : []);
      } else {
        throw new Error(data.error || 'Failed to fetch friends list.');
      }
    } catch (err) {
      setFriendError(err.message);
    } finally {
      setIsLoadingFriends(false);
    }
  }, [currentUserId]);

  useEffect(() => {
    fetchFriends();
  }, [fetchFriends]);

  // Search registered / Google-authenticated users
  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        setIsSearching(true);
        const res = await fetch(`${getRealtimeHttpBase()}/api/friends/search?q=${encodeURIComponent(q)}&userId=${encodeURIComponent(currentUserId)}`);
        const data = await res.json();
        if (!cancelled && res.ok && data.success && Array.isArray(data.users)) {
          setSearchResults(data.users);
        }
      } catch {
        // ignore transient search errors
      } finally {
        if (!cancelled) setIsSearching(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery, currentUserId]);

  // 2. Fetch Voice Messages when collaboration session is active
  const fetchSessionVoiceMessages = useCallback(async (sessionId) => {
    if (!sessionId) return;
    try {
      const res = await fetch(`${getRealtimeHttpBase()}/api/voice/session/${encodeURIComponent(sessionId)}`);
      const data = await res.json();
      if (res.ok && data.success && Array.isArray(data.messages)) {
        setVoiceMessages(data.messages);
      }
    } catch (err) {
      console.error('[TalkWithFriend] Error fetching voice history:', err);
    }
  }, []);

  useEffect(() => {
    if (activeSession?.sessionId) {
      fetchSessionVoiceMessages(activeSession.sessionId);
      setPendingFriendId(null);
      setDeclineNotice(null);
    } else {
      setVoiceMessages([]);
    }
  }, [activeSession, fetchSessionVoiceMessages]);

  // 3. Listen for live incoming voice messages via Socket notification
  useEffect(() => {
    if (!onVoiceReceived) return;
    const unsubscribe = onVoiceReceived((newMsg) => {
      console.log('[TalkWithFriend] Real-time voice message received:', newMsg);
      if (newMsg.senderId !== currentUserId) {
        soundEffects.playMessagePop();
      }
      setVoiceMessages((prev) => {
        if (prev.some((m) => m.messageId === newMsg.messageId)) return prev;
        return [...prev, newMsg];
      });
    });
    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [onVoiceReceived, currentUserId]);

  // 4. Listen for session declined events
  useEffect(() => {
    if (!onSessionDeclined) return;
    const unsubscribe = onSessionDeclined((data) => {
      console.log('[TalkWithFriend] Session declined by friend:', data);
      const friendObj = friends.find((f) => f.userId === data?.targetId);
      const friendName = friendObj ? friendObj.fullName : 'Your friend';
      setPendingFriendId(null);
      setDeclineNotice(`${friendName} is not available right now.`);
      setTimeout(() => setDeclineNotice(null), 8000);
    });
    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [onSessionDeclined, friends]);

  // 5. Listen for incoming text chat messages to play notification sound & increment badge
  useEffect(() => {
    if (!onChatReceived) return;
    const unsubscribe = onChatReceived((newMsg) => {
      console.log('[TalkWithFriend] Incoming real-time chat message:', newMsg);
      if (newMsg && newMsg.senderId !== currentUserId) {
        soundEffects.playChatNotification();
        setActiveTab((currentTab) => {
          if (currentTab !== 'chat') {
            setUnreadChatCount((prev) => prev + 1);
          }
          return currentTab;
        });
      }
    });
    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [onChatReceived, currentUserId]);

  // Reset unread chat count when viewing the chat tab
  useEffect(() => {
    if (activeTab === 'chat') {
      setUnreadChatCount(0);
    }
  }, [activeTab]);

  // Auto-scroll voice message feed
  useEffect(() => {
    if (activeTab === 'voice') {
      voiceFeedEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [voiceMessages, activeTab]);

  // Send friend session invitation
  const handleStartSession = (friend) => {
    setPendingFriendId(friend.userId);
    setDeclineNotice(null);
    sendSessionRequest(
      friend.userId,
      {
        problemSlug: problemSlug || 'two-sum',
        problemTitle: problemTitle || 'Coding Challenge'
      },
      (res) => {
        if (!res || !res.success) {
          alert(res?.error || 'Failed to send session request.');
          setPendingFriendId(null);
        }
      }
    );
  };

  // Add friend handler
  const handleAddFriend = async (e, overrideTarget = null) => {
    if (e && e.preventDefault) e.preventDefault();
    const target = (overrideTarget || addFriendInput).trim();
    if (!target || isAddingFriend) return;
    try {
      setIsAddingFriend(true);
      const res = await fetch(`${getRealtimeHttpBase()}/api/friends/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requesterId: currentUserId,
          targetEmailOrId: target
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to add friend.');
      }
      if (!overrideTarget) setAddFriendInput('');
      fetchFriends();
      alert('Friend request sent successfully!');
    } catch (err) {
      alert(`⚠️ ${err.message}`);
    } finally {
      setIsAddingFriend(false);
    }
  };

  // Accept incoming friend request
  const handleAcceptFriend = async (requesterId) => {
    try {
      const res = await fetch(`${getRealtimeHttpBase()}/api/friends/accept`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: currentUserId, requesterId })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        fetchFriends();
      } else {
        alert(data.error || 'Could not accept friend request.');
      }
    } catch (err) {
      alert(`⚠️ ${err.message}`);
    }
  };

  // Remove saved friend explicitly
  const handleRemoveFriend = async (friend) => {
    if (!window.confirm(`Remove ${friend.fullName || 'this friend'} from your friends list?`)) return;
    try {
      const res = await fetch(`${getRealtimeHttpBase()}/api/friends/${encodeURIComponent(friend.userId)}?userId=${encodeURIComponent(currentUserId)}`, {
        method: 'DELETE'
      });
      const data = await res.json();
      if (res.ok && data.success) {
        fetchFriends();
      } else {
        alert(data.error || 'Could not remove friend.');
      }
    } catch (err) {
      alert(`⚠️ ${err.message}`);
    }
  };

  // Compute friend's profile in active session
  const activeFriendId = activeSession
    ? activeSession.requesterId === currentUserId
      ? activeSession.receiverId || activeSession.participants?.find((p) => p !== currentUserId)
      : activeSession.requesterId || activeSession.participants?.find((p) => p !== currentUserId)
    : null;

  const activeFriendProfile =
    friends.find((f) => f.userId === activeFriendId) || {
      userId: activeFriendId,
      fullName: activeSession?.requesterName || 'Collaboration Partner',
      avatar: `https://api.dicebear.com/7.x/lorelei/svg?seed=${encodeURIComponent(activeFriendId || 'Friend')}&backgroundColor=ffd5dc,ffdfbf`
    };

  // Check if a friend is currently online
  const isUserOnline = (friendUserId) => {
    return onlineUsers.some((u) => u.userId === friendUserId);
  };

  // =========================================================================
  // VIEW A: ACTIVE COLLABORATION SESSION
  // =========================================================================
  if (activeSession) {
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          height: '100%',
          backgroundColor: 'var(--bg-secondary)',
          overflow: 'hidden'
        }}
      >
        {/* Active Session Header Banner */}
        <ActiveSessionHeader
          session={activeSession}
          friendProfile={activeFriendProfile}
          problemSlug={problemSlug}
          onEndSession={() => endSession(activeSession.sessionId)}
          onOpenWhiteboard={() => setIsWhiteboardModalOpen(true)}
        />

        {/* Persistent Live Broadcast Bar for Active Call or Screen Share */}
        {(isReceiving || isSharing || isCallActive) && (
          <div
            style={{
              padding: '6px 14px',
              backgroundColor: isReceiving || isSharing ? 'rgba(99, 102, 241, 0.15)' : 'rgba(16, 185, 129, 0.15)',
              borderBottom: '1px solid var(--border-color)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '0.74rem',
              fontWeight: 600,
              color: 'var(--text-primary)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span
                style={{
                  width: '8px',
                  height: '8px',
                  borderRadius: '50%',
                  backgroundColor: '#10b981',
                  boxShadow: '0 0 8px #10b981'
                }}
              />
              {isReceiving ? (
                <span>📺 {activeFriendProfile.fullName}'s Screen is Live</span>
              ) : isSharing ? (
                <span>📺 You are Broadcasting Screen to {activeFriendProfile.fullName}</span>
              ) : (
                <span>🎙️ Live Audio Call Active with {activeFriendProfile.fullName}</span>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              {(isReceiving || isSharing) && activeTab !== 'screen' && (
                <button
                  onClick={() => setActiveTab('screen')}
                  style={{
                    padding: '3px 8px',
                    backgroundColor: 'var(--accent-color)',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '4px',
                    fontSize: '0.7rem',
                    cursor: 'pointer',
                    fontWeight: 600
                  }}
                >
                  View Screen
                </button>
              )}

              {isCallActive && activeTab !== 'call' && (
                <button
                  onClick={() => setActiveTab('call')}
                  style={{
                    padding: '3px 8px',
                    backgroundColor: 'rgba(16, 185, 129, 0.2)',
                    color: '#10b981',
                    border: '1px solid rgba(16, 185, 129, 0.4)',
                    borderRadius: '4px',
                    fontSize: '0.7rem',
                    cursor: 'pointer',
                    fontWeight: 600
                  }}
                >
                  Open Call Controls
                </button>
              )}
            </div>
          </div>
        )}

        {/* Navigation Sub-Tabs: Live Voice Call, Text Chat, Whiteboard, Dry-Run, Voice Notes, Screen Share */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            padding: '6px 8px',
            borderBottom: '1px solid var(--border-color)',
            backgroundColor: 'var(--bg-tertiary)',
            overflowX: 'auto',
            scrollbarWidth: 'none',
            flexShrink: 0
          }}
        >
          {/* Sub-Tab 1: Live Voice Call (ChatGPT Orb) */}
          <button
            onClick={() => setActiveTab('call')}
            title="Live Voice Call"
            style={{
              padding: '5px 9px',
              borderRadius: '6px',
              background: activeTab === 'call' ? 'var(--bg-secondary)' : 'transparent',
              border: activeTab === 'call' ? '1px solid var(--border-color)' : '1px solid transparent',
              color: activeTab === 'call' ? 'var(--accent-color)' : 'var(--text-secondary)',
              fontWeight: activeTab === 'call' ? 700 : 500,
              fontSize: '0.74rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              whiteSpace: 'nowrap',
              flexShrink: 0,
              boxShadow: activeTab === 'call' ? '0 1px 4px rgba(0,0,0,0.1)' : 'none'
            }}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>
            </svg>
            <span>Call</span>
            {isCallActive && (
              <span
                style={{
                  width: '6px',
                  height: '6px',
                  borderRadius: '50%',
                  backgroundColor: '#10b981',
                  boxShadow: '0 0 6px #10b981'
                }}
              />
            )}
          </button>

          {/* Sub-Tab 2: Live Text Chat */}
          <button
            onClick={() => setActiveTab('chat')}
            title="Live Text Chat"
            style={{
              padding: '5px 9px',
              borderRadius: '6px',
              background: activeTab === 'chat' ? 'var(--bg-secondary)' : 'transparent',
              border: activeTab === 'chat' ? '1px solid var(--border-color)' : '1px solid transparent',
              color: activeTab === 'chat' ? 'var(--accent-color)' : 'var(--text-secondary)',
              fontWeight: activeTab === 'chat' ? 700 : 500,
              fontSize: '0.74rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              whiteSpace: 'nowrap',
              flexShrink: 0,
              boxShadow: activeTab === 'chat' ? '0 1px 4px rgba(0,0,0,0.1)' : 'none'
            }}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
            </svg>
            <span>Chat</span>
            {unreadChatCount > 0 && (
              <span
                style={{
                  fontSize: '0.62rem',
                  padding: '1px 5px',
                  backgroundColor: '#ef4444',
                  color: '#fff',
                  borderRadius: '10px',
                  fontWeight: 700,
                  boxShadow: '0 0 6px rgba(239, 68, 68, 0.6)'
                }}
              >
                {unreadChatCount}
              </span>
            )}
          </button>

          {/* Sub-Tab 3: Collaborative Fabric.js Whiteboard */}
          <button
            onClick={() => setActiveTab('whiteboard')}
            title="Collaborative Fabric.js Whiteboard"
            style={{
              padding: '5px 9px',
              borderRadius: '6px',
              background: activeTab === 'whiteboard' ? 'var(--bg-secondary)' : 'transparent',
              border: activeTab === 'whiteboard' ? '1px solid var(--border-color)' : '1px solid transparent',
              color: activeTab === 'whiteboard' ? 'var(--accent-color)' : 'var(--text-secondary)',
              fontWeight: activeTab === 'whiteboard' ? 700 : 500,
              fontSize: '0.74rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              whiteSpace: 'nowrap',
              flexShrink: 0,
              boxShadow: activeTab === 'whiteboard' ? '0 1px 4px rgba(0,0,0,0.1)' : 'none'
            }}
          >
            <span>🎨</span>
            <span>Board</span>
          </button>

          {/* Sub-Tab 4: Dry-Run Scratchpad */}
          <button
            onClick={() => setActiveTab('scratchpad')}
            title="Collaborative Dry-Run Scratchpad"
            style={{
              padding: '5px 9px',
              borderRadius: '6px',
              background: activeTab === 'scratchpad' ? 'var(--bg-secondary)' : 'transparent',
              border: activeTab === 'scratchpad' ? '1px solid var(--border-color)' : '1px solid transparent',
              color: activeTab === 'scratchpad' ? 'var(--accent-color)' : 'var(--text-secondary)',
              fontWeight: activeTab === 'scratchpad' ? 700 : 500,
              fontSize: '0.74rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              whiteSpace: 'nowrap',
              flexShrink: 0,
              boxShadow: activeTab === 'scratchpad' ? '0 1px 4px rgba(0,0,0,0.1)' : 'none'
            }}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
            </svg>
            <span>Dry-Run</span>
          </button>

          {/* Sub-Tab 5: Voice Notes */}
          <button
            onClick={() => setActiveTab('voice')}
            title="Voice Messages & Notes"
            style={{
              padding: '5px 9px',
              borderRadius: '6px',
              background: activeTab === 'voice' ? 'var(--bg-secondary)' : 'transparent',
              border: activeTab === 'voice' ? '1px solid var(--border-color)' : '1px solid transparent',
              color: activeTab === 'voice' ? 'var(--accent-color)' : 'var(--text-secondary)',
              fontWeight: activeTab === 'voice' ? 700 : 500,
              fontSize: '0.74rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              whiteSpace: 'nowrap',
              flexShrink: 0,
              boxShadow: activeTab === 'voice' ? '0 1px 4px rgba(0,0,0,0.1)' : 'none'
            }}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/>
              <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
              <line x1="12" y1="19" x2="12" y2="23"/>
              <line x1="8" y1="23" x2="16" y2="23"/>
            </svg>
            <span>Voice</span>
            {voiceMessages.length > 0 && (
              <span
                style={{
                  fontSize: '0.62rem',
                  padding: '1px 5px',
                  backgroundColor: 'var(--accent-color)',
                  color: '#fff',
                  borderRadius: '10px',
                  fontWeight: 700
                }}
              >
                {voiceMessages.length}
              </span>
            )}
          </button>

          {/* Sub-Tab 6: Screen Share */}
          <button
            onClick={() => setActiveTab('screen')}
            title="Screen Sharing"
            style={{
              padding: '5px 9px',
              borderRadius: '6px',
              background: activeTab === 'screen' ? 'var(--bg-secondary)' : 'transparent',
              border: activeTab === 'screen' ? '1px solid var(--border-color)' : '1px solid transparent',
              color: activeTab === 'screen' ? 'var(--accent-color)' : 'var(--text-secondary)',
              fontWeight: activeTab === 'screen' ? 700 : 500,
              fontSize: '0.74rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              whiteSpace: 'nowrap',
              flexShrink: 0,
              boxShadow: activeTab === 'screen' ? '0 1px 4px rgba(0,0,0,0.1)' : 'none'
            }}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="2" y="3" width="20" height="14" rx="2" ry="2"/>
              <line x1="8" y1="21" x2="16" y2="21"/>
              <line x1="12" y1="17" x2="12" y2="21"/>
            </svg>
            <span>Screen</span>
            {(isSharing || isReceiving) && (
              <span
                style={{
                  width: '6px',
                  height: '6px',
                  borderRadius: '50%',
                  backgroundColor: '#10b981',
                  boxShadow: '0 0 6px #10b981'
                }}
              />
            )}
          </button>
        </div>

        {/* Tab 1 Content: ChatGPT Voice Orb (Live Voice Call View) */}
        {activeTab === 'call' && (
          <div style={{ flex: 1, padding: '14px', overflowY: 'auto' }}>
            <ChatGPTVoiceOrb
              isCallActive={isCallActive}
              isCalling={isCalling}
              isMuted={isMuted}
              audioLevel={audioLevel}
              friendProfile={activeFriendProfile}
              onToggleMute={toggleMute}
              onEndCall={() => endLiveCall(activeFriendId)}
              onStartCall={() => startLiveCall(activeFriendId, activeFriendProfile.fullName, activeFriendProfile.avatar)}
            />
          </div>
        )}

        {/* Tab 2 Content: Live Text Chat */}
        {activeTab === 'chat' && (
          <div style={{ flex: 1, padding: '14px', overflowY: 'auto' }}>
            <FriendChatPane
              sessionId={activeSession.sessionId}
              currentUserId={currentUserId}
              currentUserName={user?.fullName || 'Saanvi Gupta'}
              friendName={activeFriendProfile.fullName}
              socketHook={socketHook}
            />
          </div>
        )}

        {/* Tab 3 Content: Collaborative Fabric.js Whiteboard */}
        {activeTab === 'whiteboard' && (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0, padding: '6px' }}>
            <CollaborativeWhiteboard
              sessionId={activeSession.sessionId}
              currentUserId={currentUserId}
              currentUserName={user?.fullName || 'Collaborator'}
              friendName={activeFriendProfile.fullName}
              socketHook={socketHook}
              isExpanded={false}
              onToggleExpand={() => setIsWhiteboardModalOpen(true)}
            />
          </div>
        )}

        {/* Tab 4 Content: Collaborative Dry-Run Scratchpad */}
        {activeTab === 'scratchpad' && (
          <div style={{ flex: 1, padding: '14px', overflowY: 'auto' }}>
            <CollaborativeScratchpad
              sessionId={activeSession.sessionId}
              currentUserId={currentUserId}
              socketHook={socketHook}
              friendName={activeFriendProfile.fullName}
            />
          </div>
        )}

        {/* Tab 4 Content: Voice Messages & Recorder */}
        {activeTab === 'voice' && (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
            <div
              style={{
                flex: 1,
                overflowY: 'auto',
                padding: '14px',
                display: 'flex',
                flexDirection: 'column'
              }}
            >
              {voiceMessages.length === 0 ? (
                <div
                  style={{
                    padding: '30px 16px',
                    textAlign: 'center',
                    color: 'var(--text-muted)'
                  }}
                >
                  <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                    No Voice Notes Yet
                  </div>
                  <p style={{ fontSize: '0.75rem', marginTop: '4px' }}>
                    Record and send async voice messages to <strong>{activeFriendProfile.fullName}</strong>.
                  </p>
                </div>
              ) : (
                voiceMessages.map((msg) => (
                  <VoiceMessagePlayer
                    key={msg.messageId || msg.id}
                    message={msg}
                    currentUserId={currentUserId}
                  />
                ))
              )}
              <div ref={voiceFeedEndRef} />
            </div>

            <VoiceMessageRecorder
              sessionId={activeSession.sessionId}
              senderId={currentUserId}
              senderName={user?.fullName || 'Saanvi Gupta'}
              receiverId={activeFriendId}
              sendViaSocketFn={sendVoiceMessageNotification}
              onSentSuccess={() => fetchSessionVoiceMessages(activeSession.sessionId)}
            />
          </div>
        )}

        {/* Tab 5 Content: Screen Share Viewer */}
        {activeTab === 'screen' && (
          <div style={{ flex: 1, padding: '14px', overflowY: 'auto' }}>
            <ScreenShareViewer
              isSharing={isSharing}
              isReceiving={isReceiving}
              localStream={localStream}
              remoteStream={remoteStream}
              remoteFrameData={remoteFrameData}
              error={rtcError}
              onStartShare={() => startScreenShare(activeFriendId)}
              onStopShare={() => stopScreenShare(activeFriendId)}
              targetFriendName={activeFriendProfile.fullName}
            />
          </div>
        )}

        {/* Spacious Collaborative Whiteboard Modal */}
        <WhiteboardModal
          isOpen={isWhiteboardModalOpen}
          onClose={() => setIsWhiteboardModalOpen(false)}
          sessionId={activeSession.sessionId}
          currentUserId={currentUserId}
          currentUserName={user?.fullName || 'Collaborator'}
          friendName={activeFriendProfile.fullName}
          socketHook={socketHook}
        />
      </div>
    );
  }

  // =========================================================================
  // VIEW B: FRIEND LIST & SESSION INVITATION VIEW
  // =========================================================================
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        backgroundColor: 'var(--bg-secondary)',
        overflow: 'hidden'
      }}
    >
      {/* Header Info */}
      <div
        style={{
          padding: '12px 14px',
          backgroundColor: 'var(--bg-tertiary)',
          borderBottom: '1px solid var(--border-color)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}
      >
        <div>
          <h4 style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            Friends & Collaborators
          </h4>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
            Start a live collaboration session to voice chat & screen share
          </span>
        </div>
        <button
          onClick={fetchFriends}
          title="Refresh Friends"
          style={{
            background: 'transparent',
            border: 'none',
            color: 'var(--text-secondary)',
            cursor: 'pointer',
            padding: '4px',
            display: 'flex',
            alignItems: 'center'
          }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M23 4v6h-6"/>
            <path d="M1 20v-6h6"/>
            <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>
          </svg>
        </button>
      </div>

      {/* Current User Identity & 1-Click Friend Switcher Banner */}
      <div
        style={{
          padding: '10px 14px',
          backgroundColor: 'rgba(99, 102, 241, 0.08)',
          borderBottom: '1px solid var(--border-color)',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <img
              src={user?.avatar || `https://api.dicebear.com/7.x/lorelei/svg?seed=${encodeURIComponent(user?.fullName || 'Guest')}&backgroundColor=b6e3f4,c0aede`}
              alt={user?.fullName || 'Guest'}
              style={{ width: '28px', height: '28px', borderRadius: '50%', objectFit: 'cover' }}
            />
            <div style={{ fontSize: '0.8rem' }}>
              <span style={{ color: 'var(--text-muted)' }}>Logged in as: </span>
              <strong style={{ color: 'var(--text-primary)' }}>{user?.fullName || 'Guest (Sign in to collaborate)'}</strong>
            </div>
          </div>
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
            ● Active
          </span>
        </div>
      </div>

      {/* Decline Feedback Banner */}
      {declineNotice && (
        <div
          style={{
            padding: '10px 14px',
            backgroundColor: 'var(--badge-error-bg)',
            borderBottom: '1px solid var(--badge-error-border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px'
          }}
        >
          <div style={{ fontSize: '0.8rem', color: 'var(--badge-error-text)', fontWeight: 600 }}>
            {declineNotice}
          </div>
          <button
            onClick={() => setDeclineNotice(null)}
            style={{
              padding: '2px 6px',
              backgroundColor: 'transparent',
              border: 'none',
              color: 'var(--badge-error-text)',
              fontSize: '0.8rem',
              cursor: 'pointer'
            }}
          >
            ✕
          </button>
        </div>
      )}

      {/* Outgoing Request Banner */}
      {pendingFriendId && (
        <div
          style={{
            padding: '10px 14px',
            backgroundColor: 'var(--badge-warning-bg)',
            borderBottom: '1px solid var(--badge-warning-border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.78rem' }}>
            <span style={{ color: 'var(--badge-warning-text)', fontWeight: 600 }}>
              Session request sent. Waiting for friend to accept...
            </span>
          </div>
          <button
            onClick={() => setPendingFriendId(null)}
            style={{
              padding: '2px 6px',
              backgroundColor: 'transparent',
              border: '1px solid var(--badge-warning-border)',
              borderRadius: '4px',
              color: 'var(--badge-warning-text)',
              fontSize: '0.7rem',
              cursor: 'pointer'
            }}
          >
            Cancel
          </button>
        </div>
      )}

      {/* Search Friends & Online Peers Bar */}
      <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border-color)', backgroundColor: 'var(--bg-secondary)' }}>
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="🔍 Search friends or online peers by name / email..."
          style={{
            width: '100%',
            backgroundColor: 'var(--bg-tertiary)',
            border: '1px solid var(--border-color)',
            borderRadius: '8px',
            padding: '7px 11px',
            fontSize: '0.8rem',
            color: 'var(--text-primary)',
            outline: 'none',
            boxSizing: 'border-box'
          }}
        />
      </div>

      {/* Friends & Online Peers List Container */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '14px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
        {/* Incoming Friend Requests */}
        {incomingRequests.length > 0 && (
          <div>
            <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--accent-color)', marginBottom: '8px', letterSpacing: '0.5px' }}>
              Incoming Friend Requests ({incomingRequests.length})
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {incomingRequests.map((req) => (
                <div key={req.friendshipId || req.requesterId} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px', backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--accent-color)', borderRadius: '10px' }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>{req.fullName}</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>{req.email}</div>
                  </div>
                  <button
                    onClick={() => handleAcceptFriend(req.requesterId)}
                    style={{ padding: '5px 12px', backgroundColor: '#10b981', color: '#fff', border: 'none', borderRadius: '6px', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer' }}
                  >
                    Accept
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Search Results (Registered / Google Users) */}
        {searchQuery.trim() && (
          <div>
            <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-secondary)', marginBottom: '8px', letterSpacing: '0.5px' }}>
              {isSearching ? 'Searching users...' : `Search Results (${searchResults.length})`}
            </div>
            {!isSearching && searchResults.length === 0 ? (
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', padding: '6px 0' }}>
                No registered users matched "{searchQuery.trim()}".
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {searchResults.map((u) => {
                  const online = isUserOnline(u.userId);
                  const alreadyFriend = friends.some((f) => f.userId === u.userId);
                  return (
                    <div key={u.userId} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px', backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--border-color)', borderRadius: '10px', gap: '8px' }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span>{u.fullName}</span>
                          {online && <span style={{ fontSize: '0.68rem', color: '#34d399' }}>● Online</span>}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis' }}>{u.email}</div>
                      </div>
                      <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
                        {online && (
                          <button
                            onClick={() => handleStartSession(u)}
                            style={{ padding: '5px 10px', backgroundColor: 'var(--accent-color)', color: '#fff', border: 'none', borderRadius: '6px', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer' }}
                          >
                            Start Session
                          </button>
                        )}
                        {!alreadyFriend && (
                          <button
                            onClick={() => handleAddFriend(null, u.email || u.userId)}
                            style={{ padding: '5px 10px', backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', borderRadius: '6px', fontSize: '0.74rem', fontWeight: 600, cursor: 'pointer' }}
                          >
                            Add Friend
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Live Online Peers (1-Click Connect) */}
        {(() => {
          const q = searchQuery.trim().toLowerCase();
          const livePeers = onlineUsers.filter((u) => {
            if (!u || !u.userId || u.userId === currentUserId) return false;
            if (friends.some((f) => f.userId === u.userId)) return false;
            if (!q) return true;
            return (
              (u.fullName && u.fullName.toLowerCase().includes(q)) ||
              (u.username && u.username.toLowerCase().includes(q)) ||
              (u.email && u.email.toLowerCase().includes(q))
            );
          });
          if (livePeers.length === 0) return null;
          return (
            <div>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: '#34d399', marginBottom: '8px', letterSpacing: '0.5px' }}>
                Online Now ({livePeers.length})
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {livePeers.map((peer) => {
                  const displayName = peer.fullName || peer.username || 'Developer';
                  const isPending = pendingFriendId === peer.userId;
                  return (
                    <div key={peer.userId} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px', backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--border-color)', borderRadius: '10px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                        <img
                          src={peer.avatar || `https://api.dicebear.com/7.x/lorelei/svg?seed=${encodeURIComponent(displayName)}&backgroundColor=b6e3f4,c0aede`}
                          alt={displayName}
                          style={{ width: '34px', height: '34px', borderRadius: '50%', objectFit: 'cover' }}
                        />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{displayName}</div>
                          <div style={{ fontSize: '0.7rem', color: '#34d399' }}>● Online & Ready</div>
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
                        {peer.userId !== 'guest_user' && (
                          <button
                            onClick={() => handleAddFriend(null, peer.email || peer.userId || displayName)}
                            style={{ padding: '6px 10px', backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', borderRadius: '8px', fontSize: '0.74rem', fontWeight: 600, cursor: 'pointer' }}
                          >
                            + Add Friend
                          </button>
                        )}
                        <button
                          onClick={() => handleStartSession({ userId: peer.userId, fullName: displayName })}
                          disabled={isPending}
                          style={{ padding: '6px 12px', backgroundColor: 'var(--accent-color)', color: '#fff', border: 'none', borderRadius: '8px', fontSize: '0.75rem', fontWeight: 700, cursor: isPending ? 'not-allowed' : 'pointer', opacity: isPending ? 0.6 : 1 }}
                        >
                          {isPending ? 'Requesting...' : 'Start Session'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}

        {/* Saved Friends Section */}
        <div>
          <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-secondary)', marginBottom: '8px', letterSpacing: '0.5px' }}>
            My Friends ({friends.length})
          </div>
          {isLoadingFriends ? (
            <div style={{ padding: '18px', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
              Loading friends list...
            </div>
          ) : friendError ? (
            <div
              style={{
                padding: '12px',
                backgroundColor: 'var(--badge-error-bg)',
                color: 'var(--badge-error-text)',
                borderRadius: '8px',
                fontSize: '0.8rem'
              }}
            >
              {friendError}
            </div>
          ) : friends.length === 0 ? (
            <div style={{ padding: '16px', textAlign: 'center', color: 'var(--text-muted)' }}>
              <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                No saved friends yet
              </div>
              <p style={{ fontSize: '0.74rem', marginTop: '4px' }}>
                Search by name/email above, click Start Session on an online peer, or add a friend below!
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {friends
                .filter((friend) => {
                  const q = searchQuery.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    (friend.fullName && friend.fullName.toLowerCase().includes(q)) ||
                    (friend.email && friend.email.toLowerCase().includes(q))
                  );
                })
                .map((friend) => {
              const online = isUserOnline(friend.userId);
              const isPending = pendingFriendId === friend.userId;
              const friendAvatar =
                friend.avatar ||
                `https://api.dicebear.com/7.x/lorelei/svg?seed=${encodeURIComponent(friend.fullName)}&backgroundColor=ffd5dc,ffdfbf`;

              return (
                <div
                  key={friend.userId}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '12px 14px',
                    backgroundColor: 'var(--bg-tertiary)',
                    border: '1px solid var(--border-color)',
                    borderRadius: '12px',
                    transition: 'all 0.15s ease',
                    boxShadow: '0 2px 6px rgba(0, 0, 0, 0.15)'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = 'var(--accent-color)';
                    e.currentTarget.style.transform = 'translateY(-1px)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = 'var(--border-color)';
                    e.currentTarget.style.transform = 'translateY(0)';
                  }}
                >
                  {/* Friend Info */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                    <div style={{ position: 'relative' }}>
                      <img
                        src={friendAvatar}
                        alt={friend.fullName}
                        style={{ width: '40px', height: '40px', borderRadius: '50%', objectFit: 'cover', border: '1.5px solid var(--border-color)' }}
                      />
                      <span
                        title={online ? 'Online' : 'Offline'}
                        style={{
                          position: 'absolute',
                          bottom: '0px',
                          right: '0px',
                          width: '11px',
                          height: '11px',
                          borderRadius: '50%',
                          backgroundColor: online ? '#10b981' : '#6b7280',
                          border: '2px solid var(--bg-tertiary)',
                          boxShadow: online ? '0 0 8px #10b981' : 'none'
                        }}
                      />
                    </div>

                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: '0.86rem',
                          fontWeight: 700,
                          color: 'var(--text-primary)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {friend.fullName}
                      </div>
                      <div
                        style={{
                          fontSize: '0.72rem',
                          color: online ? '#34d399' : 'var(--text-muted)',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                          fontWeight: 500
                        }}
                      >
                        <span>●</span>
                        <span>{online ? 'Online & Ready' : 'Offline'}</span>
                      </div>
                    </div>
                  </div>

                  {/* Start Session & Remove Actions */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                    <button
                      onClick={() => handleStartSession(friend)}
                      disabled={isPending}
                      style={{
                        padding: '7px 14px',
                        backgroundColor: online ? 'var(--accent-color)' : 'var(--bg-secondary)',
                        color: online ? '#fff' : 'var(--text-secondary)',
                        border: online ? 'none' : '1px solid var(--border-color)',
                        borderRadius: '8px',
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        cursor: isPending ? 'not-allowed' : 'pointer',
                        opacity: isPending ? 0.6 : 1,
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        whiteSpace: 'nowrap',
                        boxShadow: online ? 'var(--aura-glow)' : 'none',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <span>{isPending ? 'Requesting...' : 'Start Session'}</span>
                    </button>
                    <button
                      onClick={() => handleRemoveFriend(friend)}
                      title="Remove Friend"
                      style={{
                        padding: '7px 8px',
                        backgroundColor: 'transparent',
                        color: 'var(--text-muted)',
                        border: '1px solid var(--border-color)',
                        borderRadius: '8px',
                        fontSize: '0.72rem',
                        cursor: 'pointer'
                      }}
                    >
                      ✕
                    </button>
                  </div>
                </div>
              );
            })}
            </div>
          )}
        </div>
      </div>

      {/* Add Friend Input Footer */}
      <form
        onSubmit={handleAddFriend}
        style={{
          padding: '12px 14px',
          backgroundColor: 'var(--bg-tertiary)',
          borderTop: '1px solid var(--border-color)',
          display: 'flex',
          gap: '8px'
        }}
      >
        <input
          type="text"
          value={addFriendInput}
          onChange={(e) => setAddFriendInput(e.target.value)}
          placeholder="Add friend by email (e.g. alex@aura.dev)"
          style={{
            flex: 1,
            backgroundColor: 'var(--bg-secondary)',
            border: '1px solid var(--border-color)',
            borderRadius: '6px',
            padding: '6px 10px',
            fontSize: '0.8rem',
            color: 'var(--text-primary)',
            outline: 'none'
          }}
        />
        <button
          type="submit"
          disabled={isAddingFriend || !addFriendInput.trim()}
          style={{
            padding: '6px 12px',
            backgroundColor: 'var(--bg-secondary)',
            color: 'var(--text-primary)',
            border: '1px solid var(--border-color)',
            borderRadius: '6px',
            fontSize: '0.8rem',
            fontWeight: 600,
            cursor: isAddingFriend || !addFriendInput.trim() ? 'not-allowed' : 'pointer'
          }}
        >
          Add
        </button>
      </form>
    </div>
  );
}
