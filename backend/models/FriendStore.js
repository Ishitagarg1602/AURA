const userStore = require('./UserStore');

class FriendStore {
  constructor() {
    // Real user friendships only (no pre-seeded fake friendships)
    this.friendships = [];
  }

  getFriends(userId) {
    if (!userId || userId === 'guest_user') return [];
    const friends = [];
    for (const f of this.friendships) {
      if (f.status !== 'ACCEPTED') continue;

      let friendId = null;
      if (f.userA === userId) friendId = f.userB;
      else if (f.userB === userId) friendId = f.userA;

      if (friendId) {
        const userProfile = userStore.findById(friendId);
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

    // Check existing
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

    const newFriendship = {
      id: `fr_${Date.now()}`,
      userA: requesterId,
      userB: targetUser.userId,
      status: 'PENDING',
      createdAt: new Date().toISOString()
    };

    this.friendships.push(newFriendship);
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
    return friendship;
  }

  getIncomingRequests(userId) {
    if (!userId || userId === 'guest_user') return [];
    const pending = [];
    for (const f of this.friendships) {
      if (f.status === 'PENDING' && f.userB === userId) {
        const sender = userStore.findById(f.userA);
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
