const fs = require('fs');
const path = require('path');
const userStore = require('./UserStore');

const FRIENDSHIPS_FILE = process.env.VERCEL
  ? path.join('/tmp', 'aura-uploads', 'friendships.json')
  : path.join(__dirname, '..', 'uploads', 'friendships.json');

class FriendStore {
  constructor() {
    this.friendships = [];
    this._loadFromDisk();
  }

  _loadFromDisk() {
    try {
      if (!fs.existsSync(FRIENDSHIPS_FILE)) return;
      const raw = fs.readFileSync(FRIENDSHIPS_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        this.friendships = parsed;
      }
    } catch (err) {
      console.warn('[FriendStore] Failed loading friendships.json:', err.message);
    }
  }

  _saveToDisk() {
    try {
      const dir = path.dirname(FRIENDSHIPS_FILE);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(FRIENDSHIPS_FILE, JSON.stringify(this.friendships, null, 2), 'utf8');
    } catch (err) {
      console.warn('[FriendStore] Failed persisting friendships.json:', err.message);
    }
  }

  _snapshotProfile(user) {
    if (!user) return null;
    return {
      userId: user.userId,
      fullName: user.fullName || user.username || 'Developer',
      username: user.username || (user.email ? user.email.split('@')[0] : 'developer'),
      email: user.email || '',
      avatar: user.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(user.fullName || user.userId)}`
    };
  }

  getFriends(userId) {
    if (!userId || userId === 'guest_user') return [];
    const friends = [];
    for (const f of this.friendships) {
      if (f.status !== 'ACCEPTED') continue;

      let friendId = null;
      let fallbackProfile = null;
      if (f.userA === userId) {
        friendId = f.userB;
        fallbackProfile = f.userBProfile;
      } else if (f.userB === userId) {
        friendId = f.userA;
        fallbackProfile = f.userAProfile;
      }

      if (friendId) {
        const userProfile = userStore.findById(friendId) || fallbackProfile;
        if (userProfile) {
          friends.push({
            ...userProfile,
            friendshipId: f.id,
            status: 'ACCEPTED'
          });
        }
      }
    }
    return friends;
  }

  sendRequest(requesterId, targetEmailOrId) {
    const rawQuery = String(targetEmailOrId || '').trim();
    const q = rawQuery.toLowerCase();
    let targetUser = userStore.findByEmail(rawQuery) || userStore.findById(rawQuery);

    if (!targetUser && q) {
      const all = userStore.getAllUsers();
      targetUser = all.find(
        (u) =>
          (u.fullName && u.fullName.toLowerCase() === q) ||
          (u.username && u.username.toLowerCase() === q) ||
          (u.fullName && u.fullName.toLowerCase().includes(q))
      );
    }

    if (!targetUser) {
      throw new Error('Target user not found.');
    }

    if (targetUser.userId === requesterId) {
      throw new Error('You cannot add yourself as a friend.');
    }

    const existing = this.friendships.find(
      f => (f.userA === requesterId && f.userB === targetUser.userId) ||
           (f.userA === targetUser.userId && f.userB === requesterId)
    );

    if (existing) {
      if (existing.status === 'ACCEPTED') {
        throw new Error('You are already friends with this user.');
      }
      return existing;
    }

    const requesterUser = userStore.findById(requesterId);
    const newFriendship = {
      id: `fr_${Date.now()}`,
      userA: requesterId,
      userB: targetUser.userId,
      userAProfile: this._snapshotProfile(requesterUser),
      userBProfile: this._snapshotProfile(targetUser),
      status: 'PENDING',
      createdAt: new Date().toISOString()
    };

    this.friendships.push(newFriendship);
    this._saveToDisk();
    return newFriendship;
  }

  acceptRequest(userId, requesterId) {
    const friendship = this.friendships.find(
      f => f.userA === requesterId && f.userB === userId && f.status === 'PENDING'
    );

    if (!friendship) {
      throw new Error('Pending friend request not found.');
    }

    friendship.status = 'ACCEPTED';
    if (!friendship.userAProfile) friendship.userAProfile = this._snapshotProfile(userStore.findById(friendship.userA));
    if (!friendship.userBProfile) friendship.userBProfile = this._snapshotProfile(userStore.findById(friendship.userB));
    this._saveToDisk();
    return friendship;
  }

  removeFriend(userId, friendId) {
    const before = this.friendships.length;
    this.friendships = this.friendships.filter(
      f => !((f.userA === userId && f.userB === friendId) || (f.userA === friendId && f.userB === userId))
    );
    if (this.friendships.length !== before) {
      this._saveToDisk();
      return true;
    }
    return false;
  }

  getIncomingRequests(userId) {
    if (!userId || userId === 'guest_user') return [];
    const pending = [];
    for (const f of this.friendships) {
      if (f.status === 'PENDING' && f.userB === userId) {
        const sender = userStore.findById(f.userA) || f.userAProfile;
        if (sender) {
          pending.push({
            friendshipId: f.id,
            requesterId: sender.userId,
            fullName: sender.fullName,
            email: sender.email,
            avatar: sender.avatar,
            createdAt: f.createdAt
          });
        }
      }
    }
    return pending;
  }
}

module.exports = new FriendStore();
