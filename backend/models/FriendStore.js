const userStore = require('./UserStore');

class FriendStore {
  constructor() {
    // Relationships stored as array of { id, userA, userB, status, createdAt }
    this.friendships = [
      {
        id: 'fr_1',
        userA: 'usr_saanvi',
        userB: 'usr_ishita',
        status: 'ACCEPTED',
        createdAt: new Date().toISOString()
      },
      {
        id: 'fr_2',
        userA: 'usr_saanvi',
        userB: 'usr_alex',
        status: 'ACCEPTED',
        createdAt: new Date().toISOString()
      },
      {
        id: 'fr_3',
        userA: 'usr_ishita',
        userB: 'usr_alex',
        status: 'ACCEPTED',
        createdAt: new Date().toISOString()
      }
    ];
  }

  getFriends(userId) {
    // If user has no existing friendships, auto-link with Saanvi and Ishita for instant testing
    const hasAny = this.friendships.some(f => f.userA === userId || f.userB === userId);
    if (!hasAny && userId && userId !== 'usr_saanvi' && userId !== 'usr_ishita') {
      this.friendships.push({
        id: `fr_auto_${Date.now()}_1`,
        userA: userId,
        userB: 'usr_saanvi',
        status: 'ACCEPTED',
        createdAt: new Date().toISOString()
      });
      this.friendships.push({
        id: `fr_auto_${Date.now()}_2`,
        userA: userId,
        userB: 'usr_ishita',
        status: 'ACCEPTED',
        createdAt: new Date().toISOString()
      });
    }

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
    const targetUser = userStore.findByEmail(targetEmailOrId) || userStore.findById(targetEmailOrId);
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
}

module.exports = new FriendStore();
