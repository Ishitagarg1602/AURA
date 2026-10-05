import React, { useState, useEffect, useCallback, useRef } from 'react';
import ActiveSessionHeader from './ActiveSessionHeader';
import VoiceMessageRecorder from './VoiceMessageRecorder';
import VoiceMessagePlayer from './VoiceMessagePlayer';
import ScreenShareViewer from './ScreenShareViewer';
import { useAuth, DEMO_ACCOUNTS } from '../../hooks/useAuth';
import { soundEffects } from '../../utils/soundEffects';

export default function TalkWithFriendPane({
  problemSlug,
  problemTitle,
  socketHook,
  webRtcHook
}) {
  const { user, switchDemoUser } = useAuth();
  const currentUserId = user?.userId || 'usr_saanvi';

  const {
    onlineUsers = [],
    activeSession,
    sendSessionRequest,
    endSession,
    sendVoiceMessageNotification,
    onVoiceReceived,
    onSessionDeclined
  } = socketHook || {};

  const {
    isSharing = false,
    isReceiving = false,
    localStream = null,
    remoteStream = null,
    isCallActive = false,
    isMuted = false,
    error: rtcError = null,
    startScreenShare = () => {},
    stopScreenShare = () => {},
    startLiveCall = () => {},
    toggleMute = () => {},
    endLiveCall = () => {}
  } = webRtcHook || {};

  // Friends State
  const [friends, setFriends] = useState([]);
  const [isLoadingFriends, setIsLoadingFriends] = useState(false);
  const [friendError, setFriendError] = useState(null);
  const [addFriendInput, setAddFriendInput] = useState('');
  const [isAddingFriend, setIsAddingFriend] = useState(false);

  // Outgoing Session Request Pending State
  const [pendingFriendId, setPendingFriendId] = useState(null);
  const [declineNotice, setDeclineNotice] = useState(null);

  // Active Session Sub-tab: 'voice' | 'screen'
  const [activeTab, setActiveTab] = useState('voice');

  // Voice Messages History State
  const [voiceMessages, setVoiceMessages] = useState([]);
  const voiceFeedEndRef = useRef(null);

  // 1. Fetch Friends from Person 3's REST API
  const fetchFriends = useCallback(async () => {
    try {
      setIsLoadingFriends(true);
      setFriendError(null);
      const res = await fetch(`/api/friends?userId=${encodeURIComponent(currentUserId)}`);
      const data = await res.json();
      if (res.ok && data.success && Array.isArray(data.friends)) {
        setFriends(data.friends);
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

  // 2. Fetch Voice Messages when a collaboration session is active
  const fetchSessionVoiceMessages = useCallback(async (sessionId) => {
    if (!sessionId) return;
    try {
      const res = await fetch(`/api/voice/session/${encodeURIComponent(sessionId)}`);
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
      const friendObj = friends.find((f) => f.userId === data?.targetId) || DEMO_ACCOUNTS.find((a) => a.userId === data?.targetId);
      const friendName = friendObj ? friendObj.fullName : 'Your friend';
      setPendingFriendId(null);
      setDeclineNotice(`${friendName} isn't available right now for a session.`);
      setTimeout(() => setDeclineNotice(null), 8000);
    });
    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [onSessionDeclined, friends]);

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
  const handleAddFriend = async (e) => {
    e.preventDefault();
    if (!addFriendInput.trim() || isAddingFriend) return;
    try {
      setIsAddingFriend(true);
      const res = await fetch('/api/friends/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requesterId: currentUserId,
          targetEmailOrId: addFriendInput.trim()
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to add friend.');
      }
      setAddFriendInput('');
      fetchFriends();
      alert('Friend request sent successfully!');
    } catch (err) {
      alert(`⚠️ ${err.message}`);
    } finally {
      setIsAddingFriend(false);
    }
  };

  // Compute friend's profile in active session
  const activeFriendId = activeSession
    ? activeSession.requesterId === currentUserId
      ? activeSession.receiverId || activeSession.participants?.find((p) => p !== currentUserId)
      : activeSession.requesterId || activeSession.participants?.find((p) => p !== currentUserId)
    : null;

  const activeFriendProfile =
    friends.find((f) => f.userId === activeFriendId) ||
    DEMO_ACCOUNTS.find((a) => a.userId === activeFriendId) || {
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
        />

        {/* Live Real-Time Voice Call Toolbar (Discord/ChatGPT Voice Call) */}
        <div
          style={{
            padding: '8px 14px',
            backgroundColor: isCallActive ? 'rgba(16, 185, 129, 0.12)' : 'var(--bg-tertiary)',
            borderBottom: '1px solid var(--border-color)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '1rem' }}>{isCallActive ? '📞' : '🎧'}</span>
            <div>
              <div
                style={{
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  color: isCallActive ? 'var(--badge-success-text)' : 'var(--text-primary)'
                }}
              >
                {isCallActive
                  ? isMuted
                    ? 'Live Audio Call (Muted)'
                    : '● Live Voice Call Active'
                  : 'Live Audio Call'}
              </div>
              <div style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>
                {isCallActive
                  ? 'Speaking in real-time with zero delay'
                  : 'Talk live without recording voice notes'}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            {isCallActive ? (
              <>
                <button
                  onClick={toggleMute}
                  style={{
                    padding: '4px 10px',
                    backgroundColor: isMuted ? 'var(--badge-warning-bg)' : 'var(--bg-secondary)',
                    color: isMuted ? 'var(--badge-warning-text)' : 'var(--text-primary)',
                    border: '1px solid var(--border-color)',
                    borderRadius: '6px',
                    fontSize: '0.74rem',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  {isMuted ? '🔇 Unmute' : '🎙️ Mute'}
                </button>
                <button
                  onClick={() => endLiveCall(activeFriendId)}
                  style={{
                    padding: '4px 10px',
                    backgroundColor: 'var(--badge-error-bg)',
                    color: 'var(--badge-error-text)',
                    border: '1px solid var(--badge-error-border)',
                    borderRadius: '6px',
                    fontSize: '0.74rem',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  End Call
                </button>
              </>
            ) : (
              <button
                onClick={() => startLiveCall(activeFriendId)}
                style={{
                  padding: '5px 12px',
                  backgroundColor: '#10b981',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '6px',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px',
                  boxShadow: '0 2px 8px rgba(16, 185, 129, 0.3)'
                }}
              >
                <span>📞 Start Call</span>
              </button>
            )}
          </div>
        </div>

        {/* Sub-tab navigation: Voice Notes vs Screen Share */}
        <div
          style={{
            display: 'flex',
            borderBottom: '1px solid var(--border-color)',
            backgroundColor: 'var(--bg-tertiary)'
          }}
        >
          <button
            onClick={() => setActiveTab('voice')}
            style={{
              flex: 1,
              padding: '10px 0',
              background: 'transparent',
              border: 'none',
              borderBottom: activeTab === 'voice' ? '2px solid var(--accent-color)' : '2px solid transparent',
              color: activeTab === 'voice' ? 'var(--text-primary)' : 'var(--text-secondary)',
              fontWeight: activeTab === 'voice' ? 700 : 500,
              fontSize: '0.82rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px'
            }}
          >
            <span>🎙️ Voice Notes</span>
            {voiceMessages.length > 0 && (
              <span
                style={{
                  fontSize: '0.68rem',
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
          <button
            onClick={() => setActiveTab('screen')}
            style={{
              flex: 1,
              padding: '10px 0',
              background: 'transparent',
              border: 'none',
              borderBottom: activeTab === 'screen' ? '2px solid var(--accent-color)' : '2px solid transparent',
              color: activeTab === 'screen' ? 'var(--text-primary)' : 'var(--text-secondary)',
              fontWeight: activeTab === 'screen' ? 700 : 500,
              fontSize: '0.82rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px'
            }}
          >
            <span>🖥️ Screen Share</span>
            {(isSharing || isReceiving) && (
              <span
                style={{
                  width: '8px',
                  height: '8px',
                  borderRadius: '50%',
                  backgroundColor: '#10b981',
                  boxShadow: '0 0 6px #10b981'
                }}
              />
            )}
          </button>
        </div>

        {/* Tab 1 Content: Voice Messages & Recorder */}
        {activeTab === 'voice' && (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
            {/* Voice Messages History Feed */}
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
                  <div style={{ fontSize: '1.8rem', marginBottom: '8px' }}>🎙️</div>
                  <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                    No Voice Notes Yet
                  </div>
                  <p style={{ fontSize: '0.75rem', marginTop: '4px' }}>
                    Press the button below to record and send an asynchronous voice note to{' '}
                    <strong>{activeFriendProfile.fullName}</strong>.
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

            {/* Voice Message Recorder Dock */}
            <VoiceMessageRecorder
              sessionId={activeSession.sessionId}
              senderId={currentUserId}
              receiverId={activeFriendId}
              sendViaSocketFn={sendVoiceMessageNotification}
              onSentSuccess={() => fetchSessionVoiceMessages(activeSession.sessionId)}
            />
          </div>
        )}

        {/* Tab 2 Content: Screen Share Viewer */}
        {activeTab === 'screen' && (
          <div style={{ flex: 1, padding: '14px', overflowY: 'auto' }}>
            <ScreenShareViewer
              isSharing={isSharing}
              isReceiving={isReceiving}
              localStream={localStream}
              remoteStream={remoteStream}
              error={rtcError}
              onStartShare={() => startScreenShare(activeFriendId)}
              onStopShare={() => stopScreenShare(activeFriendId)}
              targetFriendName={activeFriendProfile.fullName}
            />
          </div>
        )}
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
            fontSize: '0.85rem'
          }}
        >
          🔄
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
              src={user?.avatar || `https://api.dicebear.com/7.x/lorelei/svg?seed=${encodeURIComponent(user?.fullName || 'User')}&backgroundColor=b6e3f4,c0aede`}
              alt={user?.fullName}
              style={{ width: '28px', height: '28px', borderRadius: '50%', objectFit: 'cover' }}
            />
            <div style={{ fontSize: '0.8rem' }}>
              <span style={{ color: 'var(--text-muted)' }}>Logged in as: </span>
              <strong style={{ color: 'var(--text-primary)' }}>{user?.fullName}</strong>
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

        <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
          To test with another window, switch this window to a friend:
        </div>

        <div style={{ display: 'flex', gap: '6px' }}>
          {DEMO_ACCOUNTS.map((acc) => {
            const isMe = acc.userId === user?.userId;
            if (isMe) return null;
            return (
              <button
                key={acc.userId}
                type="button"
                onClick={() => switchDemoUser(acc)}
                title={`Switch active user to ${acc.fullName}`}
                style={{
                  flex: 1,
                  padding: '6px 8px',
                  backgroundColor: 'var(--bg-secondary)',
                  border: '1px solid var(--accent-color)',
                  borderRadius: '6px',
                  fontSize: '0.74rem',
                  fontWeight: 600,
                  color: 'var(--accent-color)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '4px',
                  transition: 'all 0.15s ease'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = 'var(--accent-color)';
                  e.currentTarget.style.color = '#ffffff';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = 'var(--bg-secondary)';
                  e.currentTarget.style.color = 'var(--accent-color)';
                }}
              >
                <span>👤 Switch to {acc.fullName.split(' ')[0]}</span>
              </button>
            );
          })}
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
            gap: '10px',
            animation: 'fade-in 0.2s ease-out'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8rem', color: 'var(--badge-error-text)', fontWeight: 600 }}>
            <span>⚠️</span>
            <span>{declineNotice}</span>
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
            <span style={{ animation: 'aura-pulse 1s infinite' }}>⏳</span>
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

      {/* Friends List Container */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '14px' }}>
        {isLoadingFriends ? (
          <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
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
            ⚠️ {friendError}
          </div>
        ) : friends.length === 0 ? (
          <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
            <div style={{ fontSize: '1.8rem', marginBottom: '8px' }}>👥</div>
            <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
              No friends added yet
            </div>
            <p style={{ fontSize: '0.75rem', marginTop: '4px' }}>
              Add a friend using their email or user ID below to collaborate!
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {friends.map((friend) => {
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
                    padding: '10px 12px',
                    backgroundColor: 'var(--bg-tertiary)',
                    border: '1px solid var(--border-color)',
                    borderRadius: '10px',
                    transition: 'all 0.15s ease'
                  }}
                >
                  {/* Friend Info */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                    <div style={{ position: 'relative' }}>
                      <img
                        src={friendAvatar}
                        alt={friend.fullName}
                        style={{ width: '38px', height: '38px', borderRadius: '50%', objectFit: 'cover' }}
                      />
                      <span
                        title={online ? 'Online' : 'Offline'}
                        style={{
                          position: 'absolute',
                          bottom: '-1px',
                          right: '-1px',
                          width: '10px',
                          height: '10px',
                          borderRadius: '50%',
                          backgroundColor: online ? '#10b981' : '#6b7280',
                          border: '2px solid var(--bg-tertiary)',
                          boxShadow: online ? '0 0 6px #10b981' : 'none'
                        }}
                      />
                    </div>

                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: '0.85rem',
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
                          color: online ? 'var(--badge-success-text)' : 'var(--text-muted)',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px'
                        }}
                      >
                        <span>●</span>
                        <span>{online ? 'Online' : 'Offline'}</span>
                      </div>
                    </div>
                  </div>

                  {/* Start Session Action */}
                  <button
                    onClick={() => handleStartSession(friend)}
                    disabled={isPending}
                    style={{
                      padding: '6px 12px',
                      backgroundColor: online ? 'var(--accent-color)' : 'var(--bg-secondary)',
                      color: online ? '#fff' : 'var(--text-secondary)',
                      border: online ? 'none' : '1px solid var(--border-color)',
                      borderRadius: '6px',
                      fontSize: '0.78rem',
                      fontWeight: 600,
                      cursor: isPending ? 'not-allowed' : 'pointer',
                      opacity: isPending ? 0.6 : 1,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '5px',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    <span>⚡</span>
                    <span>{isPending ? 'Requesting...' : 'Start Session'}</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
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
