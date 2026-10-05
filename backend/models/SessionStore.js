class SessionStore {
  constructor() {
    this.sessions = new Map();
  }

  createSession({ requesterId, receiverId }) {
    if (!requesterId || !receiverId) {
      throw new Error('Requester and receiver IDs are required to start a session.');
    }

    const sessionId = `sess_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
    const newSession = {
      sessionId,
      requesterId,
      receiverId,
      status: 'ACTIVE',
      startedAt: new Date().toISOString(),
      endedAt: null
    };

    this.sessions.set(sessionId, newSession);
    return newSession;
  }

  endSession(sessionId) {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new Error('Session not found.');
    }

    session.status = 'ENDED';
    session.endedAt = new Date().toISOString();
    return session;
  }

  getSession(sessionId) {
    return this.sessions.get(sessionId) || null;
  }

  getUserSessionHistory(userId) {
    const history = [];
    for (const session of this.sessions.values()) {
      if (session.requesterId === userId || session.receiverId === userId) {
        history.push(session);
      }
    }
    return history.sort((a, b) => new Date(b.startedAt) - new Date(a.startedAt));
  }
}

module.exports = new SessionStore();
