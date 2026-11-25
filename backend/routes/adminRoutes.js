const express = require('express');
const router = express.Router();
const problemStore = require('../models/ProblemStore');
const { getYjsRoomsStatus } = require('../sockets/yjsServer');
const { activeCalls, activeScreenShares } = require('../sockets/webrtcSignaling');
const { sessionWhiteboardState } = require('../sockets/whiteboardHandler');
const { sessionHighlighterState } = require('../sockets/highlighterHandler');

/**
 * GET /api/admin/system/metrics
 * Returns real-time server telemetry: CPU/RAM, socket rooms, active WebRTC calls, Yjs peers
 */
router.get('/system/metrics', (req, res) => {
  try {
    const mem = process.memoryUsage();
    const uptimeSec = Math.round(process.uptime());
    const hours = Math.floor(uptimeSec / 3600);
    const minutes = Math.floor((uptimeSec % 3600) / 60);
    const seconds = uptimeSec % 60;

    const yjsRooms = getYjsRoomsStatus();
    const totalYjsPeers = yjsRooms.reduce((sum, r) => sum + r.activePeers, 0);

    const metrics = {
      status: 'HEALTHY',
      service: 'AURA Execution & Collaboration Gateway',
      serverTime: new Date().toISOString(),
      uptime: {
        seconds: uptimeSec,
        formatted: `${hours}h ${minutes}m ${seconds}s`
      },
      memory: {
        rssMb: Math.round(mem.rss / 1024 / 1024),
        heapUsedMb: Math.round(mem.heapUsed / 1024 / 1024),
        heapTotalMb: Math.round(mem.heapTotal / 1024 / 1024)
      },
      telemetry: {
        totalDatasetProblems: problemStore.getAllProblems().length,
        activeWebRtcCalls: activeCalls.size,
        activeScreenShares: activeScreenShares.size,
        activeWhiteboardSessions: sessionWhiteboardState.size,
        activeHighlighterSessions: sessionHighlighterState.size,
        activeYjsRoomsCount: yjsRooms.length,
        totalConnectedYjsPeers: totalYjsPeers
      },
      yjsRoomsDetail: yjsRooms
    };

    res.json({ success: true, metrics });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/admin/problems
 * Returns administrative problem list with testcase counts
 */
router.get('/problems', (req, res) => {
  try {
    const all = problemStore.getAllProblems();
    const list = all.slice(0, 100).map(p => {
      const full = problemStore.getInternalProblemBySlug(p.slug);
      return {
        ...p,
        sampleTestCasesCount: full ? (full.sampleTestCases || []).length : 0,
        hiddenTestCasesCount: full ? (full.hiddenTestCases || []).length : 0
      };
    });

    res.json({ success: true, count: list.length, problems: list });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/admin/problems
 * Creates a new problem in the platform dataset
 */
router.post('/problems', (req, res) => {
  try {
    const { title, slug, difficulty, category, description, constraints, inputFormat, outputFormat, sampleTestCases, hiddenTestCases } = req.body;

    if (!title || !slug) {
      return res.status(400).json({ success: false, error: 'Title and slug are required.' });
    }

    const created = problemStore.addProblem({
      title,
      slug,
      difficulty,
      category,
      description,
      constraints,
      inputFormat,
      outputFormat,
      sampleTestCases,
      hiddenTestCases
    });

    res.status(201).json({
      success: true,
      message: `Problem '${created.title}' successfully created.`,
      problem: created
    });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/admin/upload-testcases
 * Appends test cases to an existing problem
 */
router.post('/upload-testcases', (req, res) => {
  try {
    const problemSlug = req.body.problemSlug || req.body.slug;
    const testCases = req.body.testCases;

    if (!problemSlug || !Array.isArray(testCases)) {
      return res.status(400).json({ success: false, error: 'problemSlug (or slug) and testCases array are required.' });
    }

    const result = problemStore.addTestCases(problemSlug, testCases);

    res.json({
      success: true,
      message: `Successfully added ${testCases.length} test cases to '${problemSlug}'.`,
      slug: result.slug,
      sampleCount: result.sampleCount,
      hiddenCount: result.hiddenCount,
      details: result
    });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

module.exports = router;
