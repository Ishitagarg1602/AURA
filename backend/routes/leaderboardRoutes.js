const express = require('express');
const router = express.Router();
const submissionStore = require('../models/SubmissionStore');

// Default platform leaderboard rankings (seeded with baseline scores)
const defaultLeaderboardUsers = [
  {
    rank: 1,
    userId: 'usr_saanvi',
    username: 'saanvi_gupta',
    fullName: 'Saanvi Gupta',
    avatar: 'https://api.dicebear.com/7.x/lorelei/svg?seed=SaanviGupta&backgroundColor=b6e3f4,c0aede,d1d4f9',
    score: 2840,
    problemsSolved: 48,
    independenceRate: 96.2,
    streakDays: 14,
    badge: '🏆 Grandmaster',
    tier: 'DIAMOND'
  },
  {
    rank: 2,
    userId: 'usr_alex',
    username: 'alex_jagdhari',
    fullName: 'Alex Jagdhari',
    avatar: 'https://api.dicebear.com/7.x/lorelei/svg?seed=AlexJagdhari&backgroundColor=d1d4f9,c0aede',
    score: 2610,
    problemsSolved: 42,
    independenceRate: 92.5,
    streakDays: 9,
    badge: '⚡ Fast Thinker',
    tier: 'PLATINUM'
  },
  {
    rank: 3,
    userId: 'usr_ishita',
    username: 'ishita_garg',
    fullName: 'Ishita Garg',
    avatar: 'https://api.dicebear.com/7.x/lorelei/svg?seed=IshitaGarg&backgroundColor=ffd5dc,ffdfbf',
    score: 2380,
    problemsSolved: 39,
    independenceRate: 89.0,
    streakDays: 7,
    badge: '🎯 Precision Solver',
    tier: 'GOLD'
  },
  {
    rank: 4,
    userId: 'usr_dev',
    username: 'dev_sharma',
    fullName: 'Dev Sharma',
    avatar: 'https://api.dicebear.com/7.x/lorelei/svg?seed=DevSharma&backgroundColor=c0aede,b6e3f4',
    score: 2150,
    problemsSolved: 34,
    independenceRate: 91.4,
    streakDays: 5,
    badge: '🔥 Consistent Learner',
    tier: 'GOLD'
  },
  {
    rank: 5,
    userId: 'usr_elena',
    username: 'elena_rostov',
    fullName: 'Elena Rostov',
    avatar: 'https://api.dicebear.com/7.x/lorelei/svg?seed=ElenaRostov&backgroundColor=ffd5dc,d1d4f9',
    score: 1980,
    problemsSolved: 31,
    independenceRate: 87.5,
    streakDays: 4,
    badge: '🌟 Rising Star',
    tier: 'SILVER'
  }
];

/**
 * GET /api/leaderboard
 * Query parameters: type ('global' | 'weekly' | 'friends'), limit (number)
 */
router.get('/', (req, res) => {
  try {
    const { type = 'global', limit = 50 } = req.query;
    const parsedLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));

    let board = [...defaultLeaderboardUsers];

    // Weekly adjustment (slightly different scores for weekly tab)
    if (type === 'weekly') {
      board = board.map(u => ({
        ...u,
        score: Math.round(u.score * 0.35),
        problemsSolved: Math.round(u.problemsSolved * 0.4),
        badge: 'Weekly Contender'
      })).sort((a, b) => b.score - a.score);
    } else if (type === 'friends') {
      // Friends tab: sample subset of friends
      board = board.filter(u => ['usr_saanvi', 'usr_alex', 'usr_ishita'].includes(u.userId));
    }

    // Re-index ranks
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
 * Returns specific user's ranking, percentile, and stats
 */
router.get('/user/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    const foundIdx = defaultLeaderboardUsers.findIndex(u => u.userId === userId);

    if (foundIdx !== -1) {
      const user = defaultLeaderboardUsers[foundIdx];
      const percentile = Math.max(1, Math.round(((defaultLeaderboardUsers.length - foundIdx) / defaultLeaderboardUsers.length) * 100));
      const userObj = {
        ...user,
        rank: foundIdx + 1,
        percentile: `Top ${100 - percentile + 1}%`
      };
      return res.json({
        success: true,
        user: userObj,
        userRank: userObj
      });
    }

    // Fallback for new/guest users
    const fallbackObj = {
      userId,
      rank: defaultLeaderboardUsers.length + 1,
      score: 120,
      problemsSolved: 1,
      independenceRate: 100.0,
      badge: '🌱 Novice Solver',
      percentile: 'Top 99%'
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
