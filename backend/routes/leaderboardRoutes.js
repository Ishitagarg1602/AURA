const express = require('express');
const router = express.Router();
const userStore = require('../models/UserStore');
const submissionStore = require('../models/SubmissionStore');
const problemStore = require('../models/ProblemStore');
const friendStore = require('../models/FriendStore');

function computeTierAndBadge(score, streakDays) {
  if (score >= 2800) return { tier: 'DIAMOND', badge: 'Grandmaster' };
  if (score >= 2400) return { tier: 'PLATINUM', badge: 'Fast Thinker' };
  if (score >= 1800) return { tier: 'GOLD', badge: 'Precision Solver' };
  if (score >= 600 || streakDays >= 2) return { tier: 'SILVER', badge: 'Rising Star' };
  return { tier: 'BRONZE', badge: 'Novice Solver' };
}

function difficultyPoints(difficulty = '') {
  const d = String(difficulty).toUpperCase();
  if (d === 'HARD') return 120;
  if (d === 'MEDIUM') return 80;
  return 50;
}

function computeStreakDays(dates) {
  if (!dates || dates.length === 0) return 0;
  const uniqueDays = Array.from(new Set(dates.map(d => String(d).slice(0, 10)).filter(Boolean))).sort().reverse();
  if (uniqueDays.length === 0) return 0;

  let streak = 1;
  for (let i = 1; i < uniqueDays.length; i++) {
    const prev = new Date(uniqueDays[i - 1]);
    const curr = new Date(uniqueDays[i]);
    const diffDays = Math.round((prev - curr) / (1000 * 60 * 60 * 24));
    if (diffDays === 1) streak++;
    else break;
  }
  return streak;
}

function buildLiveLeaderboard(type = 'global') {
  const users = userStore.getAllUsers();
  const allSubs = submissionStore.submissions || [];
  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;

  const rows = users.map((u) => {
    const userSubs = allSubs.filter(s => s.userId === u.userId);
    const relevantSubs = type === 'weekly'
      ? userSubs.filter(s => new Date(s.createdAt || s.submittedAt || 0).getTime() >= sevenDaysAgo)
      : userSubs;

    const acceptedBySlug = new Map();
    const indepSamples = [];
    const solveDates = [];

    for (const sub of relevantSubs) {
      if (sub.createdAt || sub.submittedAt) {
        solveDates.push(sub.createdAt || sub.submittedAt);
      }
      if (typeof sub.independenceScore === 'number') {
        indepSamples.push(sub.independenceScore);
      }
      if (sub.verdict === 'ACCEPTED') {
        const slug = sub.problemSlug || sub.problemId;
        const prob = problemStore.getProblemBySlug(slug);
        const pts = Math.round(difficultyPoints(prob?.difficulty) * ((sub.independenceScore || 100) / 100));
        const prevBest = acceptedBySlug.get(slug) || 0;
        if (pts > prevBest) acceptedBySlug.set(slug, pts);
      }
    }

    const totalScore = Array.from(acceptedBySlug.values()).reduce((a, b) => a + b, 0);
    const problemsSolved = acceptedBySlug.size;
    const streakDays = computeStreakDays(solveDates);
    const independenceRate = indepSamples.length > 0
      ? Number((indepSamples.reduce((a, b) => a + b, 0) / indepSamples.length).toFixed(1))
      : 100;

    const { tier, badge } = computeTierAndBadge(totalScore, streakDays);

    return {
      userId: u.userId,
      username: u.username || u.email.split('@')[0],
      fullName: u.fullName,
      avatar: u.avatar,
      score: totalScore,
      problemsSolved,
      liveSolvedCount: problemsSolved,
      independenceRate,
      streakDays,
      badge: type === 'weekly' ? 'Weekly Contender' : badge,
      tier
    };
  });

  rows.sort((a, b) => b.score - a.score || b.problemsSolved - a.problemsSolved || b.independenceRate - a.independenceRate);
  return rows.map((row, idx) => ({ ...row, rank: idx + 1 }));
}

/**
 * GET /api/leaderboard
 * Query parameters: type ('global' | 'weekly' | 'friends'), userId (optional), limit (number)
 */
router.get('/', (req, res) => {
  try {
    const { type = 'global', limit = 50, userId } = req.query;
    const parsedLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));

    let board = buildLiveLeaderboard(type);

    if (type === 'friends') {
      const targetUserId = userId || 'guest_user';
      if (!targetUserId || targetUserId === 'guest_user') {
        board = [];
      } else {
        const friends = friendStore.getFriends(targetUserId) || [];
        const allowedIds = new Set([targetUserId, ...friends.map(f => f.userId)]);
        board = board.filter(u => allowedIds.has(u.userId));
      }
    }

    const rankedList = board.slice(0, parsedLimit).map((user, idx) => ({
      ...user,
      rank: idx + 1
    }));

    res.json({
      success: true,
      type,
      totalParticipants: board.length,
      count: rankedList.length,
      leaderboard: rankedList
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/leaderboard/user/:userId
 * Returns specific user's real-time ranking, percentile, and stats
 */
router.get('/user/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    const board = buildLiveLeaderboard('global');
    const foundIdx = board.findIndex(u => u.userId === userId);

    if (foundIdx !== -1) {
      const user = board[foundIdx];
      const topPct = Math.max(1, Math.round(((foundIdx + 1) / board.length) * 100));
      const userObj = {
        ...user,
        rank: foundIdx + 1,
        percentile: (user.score > 0 || user.problemsSolved > 0) ? `Top ${topPct}%` : 'Unranked'
      };
      return res.json({
        success: true,
        user: userObj,
        userRank: userObj
      });
    }

    const storedUser = userStore.findById(userId);
    const fallbackObj = {
      userId,
      fullName: storedUser?.fullName || 'Guest Developer',
      username: storedUser?.username || 'guest',
      avatar: storedUser?.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(userId)}`,
      rank: board.length + 1,
      score: 0,
      problemsSolved: 0,
      independenceRate: 100.0,
      streakDays: 0,
      tier: 'BRONZE',
      badge: 'Novice Solver',
      percentile: 'Unranked'
    };
    res.json({
      success: true,
      user: fallbackObj,
      userRank: fallbackObj
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
