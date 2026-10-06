# AURA — Code with Something That Thinks Back
## Master Product & Architectural Specification Document

---

## Executive Summary & Core Philosophy

### 1. The Need
Programming is fundamentally an exercise in reasoning, experimentation, and structured problem-solving, rather than mere code generation. While traditional classroom environments naturally cultivate peer discussion, real-time feedback, and alternative algorithmic approaches, self-practice often leaves learners in isolation. In this environment, students frequently depend on AI tools for immediate answers or full code snippets—an over-reliance that hinders the development of true, independent problem-solving capabilities.

### 2. Current Landscape
* **AI Coding Assistants:** Boost developer productivity through automated code completion and routine code generation.
* **Socratic Programming Tutors:** Encourage active learning using guided questions and incremental hints.
* **The Existing Gap:** A critical disconnect remains between what a learner *intends* to implement conceptually versus what their code *actually* executes.

### 3. AURA: Proposed Approach
AURA is a voice-first, multimodal AI pair programmer designed specifically for deep programming practice and skill development:
* **Multimodal Context Awareness:** Listens to the learner's spoken reasoning while analyzing real-time code changes, problem context, and execution outputs.
* **Intention–Implementation Alignment (IIA):** Uses specialized IIA analysis to identify structural and conceptual gaps between user intent and code implementation.
* **Progressive Socratic Guidance:** Delivers step-by-step hints and probing questions to guide discovery without spoiling complete solutions.
* **Adaptive Skill Progression:** Extends beyond single problems through continuous mastery tracking and personalized practice paths.
* **Collaborative Pair Programming:** Powers multi-user coding sessions where AURA actively facilitates peer-to-peer discussion and code review.

### 4. The Core Principle
> **“Copilot writes code for you, but AURA thinks with you.”**

---

# 1. System Module Decomposition (Modules A → Z)

```
                                  +------------------------------------------+
                                  |         AURA Web Client (UI/UX)          |
                                  +--------------------+---------------------+
                                                       |
                                             REST / WebSockets / WebRTC
                                                       |
+------------------------------------------------------+------------------------------------------------------+
|                                                 API Gateway                                                 |
+----+-------------+------------+------------+------------+-------------+-------------+-------------+-------------+
     |             |            |            |            |             |             |             |             |
+----v----+   +----v----+  +----v----+  +----v----+  +----v----+   +----v----+   +----v----+   +----v----+   +----v----+
| Auth &  |   | Problem |  | Saved   |  | Skill   |  | Social  |   | Admin   |   | AI & IIA|   | Voice   |   | Collab  |
| Users   |   | Service |  | Code    |  | Matrix  |  | & Chat  |   | Panel   |   | Engine  |   | Service |   | Engine  |
+---------+   +----+----+  +---------+  +---------+  +----+----+   +---------+   +----+----+   +---------+   +---------+
                   |                                      |                           |
              +----v--------------------+            +----v--------------------+      |
              | Code Execution Sandbox  |            | WebRTC Media Signaling  |      |
              | (Java & C++ Judge Pool) |            +-------------------------+      |
              +-------------------------+                                             |
                                                                                      |
+-------------------------------------------------------------------------------------v-----------------------+
|                                             Primary Storage Layer                                           |
|                               (PostgreSQL + Redis Cache + Vector/State Store)                               |
+-------------------------------------------------------------------------------------------------------------+
```

### Module Breakdown Matrix

| Module | Core Purpose & Why Needed | Frontend Interface | Backend Services & Engine | Data Entities | Inter-Module Communication |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **A. Auth & User Management** | Authenticates users, secures sessions, manages roles (User/Admin). | Login, Signup, OAuth, Password Reset, Profile Settings. | JWT token verification, password hashing (Argon2/bcrypt), session refresh logic. | `User`, `Profile`, `UserRole`, `AuthSession` | Communicates with DB; passes identity headers to all micro-services via API Gateway. |
| **B. Coding Problem Platform** | Serves problem statements, constraints, test cases, and editorial data. | Problem list table, filter by topic/difficulty/tags, problem view pane. | Querying/filtering problems, pagination, test case payload sanitization. | `Problem`, `TestCase`, `Topic`, `Tag`, `Editorial` | Feeds Problem Service data to Coding Workspace, Execution Engine, and Recommendation Engine. |
| **C. Online Code Editor** | Provides an IDE workspace with syntax highlighting, autocomplete, and theme options. | Monaco Editor interface with line numbers, code folding, hotkeys. | Receives editor state, syncs cursor, manages syntax diagnostics. | `EditorSettings`, `DraftCode` | Transmits code payload to Execution Engine (F) and local auto-saver (G). |
| **D. Java Compiler Service** | Compiles and verifies Java source code. | Java code template, compiler warning display. | JDK execution pipeline (`javac`), bytecode generation, classpath isolation. | `CompilationOutput`, `CompilerLog` | Triggered by Execution Judge (F); sends stdout/stderr/exit codes back to client. |
| **E. C++ Compiler Service** | Compiles C++ source code with modern flags (`g++ -O2 -std=c++20`). | C++ starter template, optimization flag display. | GCC/Clang compilation worker, binary generation in sandboxed temp directory. | `CompilationOutput`, `CompilerLog` | Triggered by Execution Judge (F); returns binary execution status to Judge. |
| **F. Code Execution & Judge System** | Runs compiled binaries against standard/hidden test cases under strict sandbox limits. | Run/Submit progress bar, test case pass/fail badges, runtime, memory metric display. | Process isolation (cgroups/seccomp/Docker), CPU time cap (e.g., 2.0s), RAM cap (256MB), input piping, diff engine. | `Submission`, `TestResult`, `ExecutionRun` | Receives code from C/D/E, queries Hidden Test Cases from B, sends metrics to H, N, O, P, Q, R. |
| **G. Code Saving & Version History** | Ensures zero work loss via auto-save and full version history timeline. | "Saved" indicator badge, history dropdown modal, diff visualizer. | Debounced auto-save handler, Git-like diff tree generation, version snapshots. | `CodeVersion`, `DraftSnapshot` | Interacts with Monaco Editor (C) and DB; supplies historical code changes to AURA (H). |
| **H. AURA AI Assistant** | Central intelligence engine analyzing reasoning, code divergence, and providing hints. | Collapsible AURA panel with Socratic hint feed, interactive prompt input. | LLM Orchestrator (Observe $\rightarrow$ Interpret $\rightarrow$ Decide $\rightarrow$ Interact loop), prompt builder with context stack. | `AIInteraction`, `ContextWindow`, `HintLog` | Subscribes to Execution Judge (F), Version History (G), Skill Matrix (N), IIA Engine (P/R). |
| **I. Voice Interaction** | Converts user voice queries into text reasoning inputs for AURA. | Push-to-talk / Hands-free mic toggle button, audio visualizer wave. | Speech-to-Text (STT) pipeline (Whisper/Web Speech API), noise filtering, language detection. | `VoiceTranscript`, `AudioMetadata` | Routes transcriptions directly into AURA AI Engine (H) and IIA Engine (P). |
| **J. Friend Chat** | Direct messaging between connected peers on the platform. | Persistent chat sidebar/drawer, message bubbles, code snippet preview card. | WebSocket server (Socket.io/WS), message queue, online presence tracker. | `Friendship`, `DirectMessage`, `ChatAttachment` | Syncs with Notifications (V) and User Presence service. |
| **K. Friend-to-Friend Voice/Video Calling** | Peer-to-peer audio/video calling for joint study and code review. | Floating video call window, mute mic, disable camera, screen share controls. | WebRTC signaling server (ICE/STUN/TURN), peer session coordination. | `CallSession`, `CallParticipant` | Operates alongside Friend Chat (J) and Collaborative Coding (M). |
| **L. AI Voice Conversation** | Low-latency voice dialogue directly with AURA. | Voice mentor avatar/pulse animation, live speech captions. | Low-latency STT $\rightarrow$ LLM Reasoning Engine $\rightarrow$ TTS (Text-to-Speech) pipeline. | `AURAConversationAudio` | Integrates Voice STT (I), AURA Intelligence (H), and Audio Output player. |
| **M. Collaborative Coding** | Real-time multi-user pair programming in a single problem room. | Multi-cursor editor (showing user presence colors), shared console output. | CRDT / Operational Transform (OT) synchronization server via WebSockets. | `CollabSession`, `CollabEvent` | Connects Editor (C), Chat (J), Calls (K), and AURA Dual-Hypothesis Observer (H). |
| **N. Skill/Topic Tracking** | Maps user performance across algorithms/data structures. | Topic breakdown radar chart, mastery progression bars (e.g., DP: 42%). | Quantitative skill estimator calculating decaying exponential averages over solved problems. | `UserTopicSkill`, `TopicMasteryLog` | Consumes Judge (F) & Independence (O) results; feeds Recommendations (U). |
| **O. Independent Solving Analysis** | Evaluates how autonomously a problem was solved. | Independence Score badge (0–100%), "Self-Reliant Solve" certificate tag. | Algorithm computing penalty deduction based on hint level requested, time elapsed, and failed attempts. | `IndependenceMetric` | Consumes AURA interaction logs (H) and Judge logs (F); updates User Profile & Leaderboard. |
| **P. Intention-Implementation Alignment (IIA)** | Detects mismatches between user's stated plan and actual code. | AURA Socratic alert banner: *"You mentioned sliding window, but left pointer is static."* | Natural Language AST parser + Intent semantic analyzer comparing user claims vs code AST patterns. | `IIAMismatchLog` | Receives transcript from Voice (I) or Chat (H) and Code AST from Editor (C). |
| **Q. Confidence & Mastery Analysis** | Predicts topic retention and user self-efficacy. | Confidence metric curve, perceived vs actual capability gap indicator. | Bayesian knowledge tracing model combining accuracy, hint dependency, and time-lapse retention. | `LearnerCognitiveModel` | Consumes Skill Tracking (N) and Independence metrics (O). |
| **R. Code Optimization Analysis** | Evaluates solution time/space efficiency against asymptotic optimal limits. | Post-submission analysis modal with $O(N)$ expected vs $O(N^2)$ actual breakdown. | Static AST analysis combined with empirical benchmark profiling across variable test sizes ($N$). | `OptimizationProfile` | Triggered by Submission Judge (F); feeds Feedback to AURA AI (H) & Dashboard (T). |
| **S. Leaderboard** | Ranks platform users dynamically. | Global / Friends / Weekly leaderboard tables with filters. | Background aggregation worker computing weighted rank scores ($S = \text{Problems} \times \text{Independence} \times \text{Difficulty}$). | `LeaderboardCache`, `RankSnapshot` | Consumes solved submissions (F) and Independence metrics (O). |
| **T. User Dashboard** | Central analytics overview of user growth. | Rich visual dashboard: Heatmap grid, Skill radar, Recent submissions, AI dependence ratio. | Aggregation API compiling user activity metrics into cached dashboard payload. | `DashboardAggregates` | Pulls data from DB tables across N, O, P, Q, R, S, U. |
| **U. Recommendations Engine** | Suggests optimal next problems to maximize learning rate. | "Recommended for You" cards on dashboard with target learning objectives. | Recommendation algorithm matching weak skill graph nodes with ideal problem difficulty tags. | `RecommendationQueue` | Queries User Skill Matrix (N/Q) and Problem Database (B). |
| **V. Notifications** | Alerts users of friend requests, platform achievements, and reminders. | Bell icon notification dropdown, toast push notifications. | Real-time WebSocket notifier + asynchronous event broker (Redis Pub/Sub). | `NotificationItem` | Triggered by Social (J/K), Leaderboard (S), and Recommendation (U) modules. |
| **W. Admin Panel** | Management interface for system operators. | Content management dashboard: CRUD problems, review test cases, view system metrics. | Administrative RBAC API endpoints, batch test-case uploader, system log monitor. | `AdminAuditLog` | Manages Problem DB (B), Topic Data (N), and System Configuration. |
| **X. Database** | Relational & cache storage foundation for all persistent data. | N/A (System Tier). | Relational DB engine (PostgreSQL) + In-memory cache layer (Redis). | All relational schemas and caching keys. | Serves all platform backend services. |
| **Y. Security** | Protects system endpoints, user accounts, and code execution. | Security verification (CAPTCHA, OAuth consent, 2FA prompt). | WAF rate limiting, JWT token rotation, HTML/SQL injection sanitization, process sandbox boundaries. | `SecurityLog`, `RateLimitKey` | Wraps API Gateway and execution containers. |
| **Z. Deployment Architecture** | High-availability cloud infrastructure hosting services. | System Status Page. | Docker Container Orchestration (Kubernetes / Cloud Engine), CI/CD pipelines, CDN assets. | Infra Configuration Files. | Hosts and scales all modules. |

---

# 2. End-to-End User Journey

```
[ Signup / Auth ] ---> [ Dashboard & Recommendations ] ---> [ Problem Selection ]
                                                                  |
                                                                  v
[ Solution Submission ] <--- [ Code Execution & Run ] <--- [ Interactive Coding Workspace ]
           |                                                      |
           +---> [ Optimization Analysis ]                        +---> [ AURA AI Interaction ]
           |                                                            (Voice / Text Socratic)
           +---> [ Skill Graph Update ]                                   |
           |                                                              v
           +---> [ Dashboard Refresh & Next Problem ]             [ Intention-Implementation ]
                                                                  [ Alignment (IIA) Check  ]
```

---

# 3. Problem Taxonomy & Schema Standard

Standard categories across 100 core coding problems:
`Arrays`, `Strings`, `Hashing`, `Two Pointers`, `Sliding Window`, `Binary Search`, `Sorting`, `Linked List`, `Stack`, `Queue`, `Recursion`, `Backtracking`, `Trees`, `Binary Search Tree`, `Heap`, `Greedy`, `Graphs`, `Dynamic Programming`, `Bit Manipulation`, `Math`.

### JSON Schema Standard
```json
{
  "problemId": "prob_arr_001",
  "title": "Two Sum",
  "slug": "two-sum",
  "difficulty": "EASY",
  "topics": ["Arrays", "Hashing"],
  "description": "Given an array of integers `nums` and an integer `target`, return indices of the two numbers such that they add up to `target`.",
  "inputFormat": "First line contains integer N. Second line contains N integers. Third line contains target.",
  "outputFormat": "Two space-separated integers representing 0-based indices.",
  "constraints": "2 <= nums.length <= 10^4\n-10^9 <= nums[i] <= 10^9",
  "expectedComplexity": {
    "time": "O(N)",
    "space": "O(N)"
  },
  "hints": [
    {"level": 1, "text": "Think about what information you need to remember while scanning the array."},
    {"level": 2, "text": "Would a HashMap help you look up previously seen complement values in O(1) time?"},
    {"level": 3, "text": "Pseudocode:\nFor each num at index i:\n  complement = target - num\n  if complement in map: return [map[complement], i]\n  map[num] = i"}
  ],
  "sampleTestCases": [
    { "input": "4\n2 7 11 15\n9", "expectedOutput": "0 1" }
  ],
  "hiddenTestCases": [
    { "input": "3\n3 2 4\n6", "expectedOutput": "1 2" }
  ]
}
```

---

# 4. AURA AI Core & Cognition Loop

AURA operates on a continuous feedback loop:

$$\text{OBSERVE} \longrightarrow \text{INTERPRET} \longrightarrow \text{UPDATE} \longrightarrow \text{EVALUATE} \longrightarrow \text{DECIDE} \longrightarrow \text{INTERACT} \longrightarrow \text{LEARN}$$

```
+-----------------------------------------------------------------------------------+
|                                  OBSERVE                                          |
|  - Spoken / Typed Reasoning (Voice & Chat)                                        |
|  - Monaco Code State & AST Structural Tree                                        |
|  - Execution Output (Compilation Error, TLE, Passed/Failed Test Cases)            |
+----------------------------------------+------------------------------------------+
                                         |
                                         v
+-----------------------------------------------------------------------------------+
|                                 INTERPRET & IIA                                   |
|  Compare STATED INTENTION vs ACTUAL IMPLEMENTATION AST                             |
|  Example mismatch: Stated "Sliding Window" | Code: Fixed nested loop O(N^2)            |
+----------------------------------------+------------------------------------------+
                                         |
                                         v
+-----------------------------------------------------------------------------------+
|                             EVALUATE & DECIDE (Intervention Policy)               |
|  Calculate: Interruption Cost vs. Learning Value                                  |
|  Options: [ STAY SILENT ] or [ SOCRATIC QUESTION ] or [ PROGRESSIVE HINT ]        |
+----------------------------------------+------------------------------------------+
                                         |
                                         v
+-----------------------------------------------------------------------------------+
|                                    INTERACT                                       |
|  Deliver non-intrusive Socratic prompt in text or voice modal                     |
+-----------------------------------------------------------------------------------+
```

---

# 5. Progressive Socratic Assistance Ladder

```
[ Level 0: Silence ] 
        │
        ▼
[ Level 1: Conceptual Hint ] ─────────► "What pattern allows linear lookup?"
        │
        ▼
[ Level 2: Data Structure Hint ] ────► "Could a HashMap store target complements?"
        │
        ▼
[ Level 3: High-Level Pseudocode ] ──► Structured algorithm steps (no code).
        │
        ▼
[ Level 4: Line-Level Guidance ] ────► "Inspect line 14: your pointer doesn't increment."
        │
        ▼
[ Level 5: Complete Solution ] ──────► Full optimal code (Heavy Independence Penalty).
```

---

# 6. Quantitative Independence Score & Topic Skill Graph

### Independence Score Formula
For submission $S$:

$$I(S) = \max \left( 0, \; 100 - \sum (\text{HintPenalty}_i) - 5 \times (\text{FailedSubmissions}) - 2 \times (\text{CompilationErrors}) \right)$$

* **Level 1 Hint**: $-5\%$
* **Level 2 Hint**: $-12\%$
* **Level 3 Hint**: $-25\%$
* **Level 4 Hint**: $-45\%$
* **Level 5 Hint**: $-85\%$

### Topic Mastery Moving Average
$$M_{T, \text{new}} = \alpha \cdot \left( \text{Score} \times \frac{I(S)}{100} \right) + (1 - \alpha) \cdot M_{T, \text{old}} \quad (\alpha = 0.25)$$

---

# 7. Database Entity Relationship Model (SQL)

```sql
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username VARCHAR(50) UNIQUE NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    preferred_language VARCHAR(10) DEFAULT 'JAVA',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE problems (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(255) NOT NULL,
    slug VARCHAR(255) UNIQUE NOT NULL,
    difficulty VARCHAR(20) CHECK (difficulty IN ('EASY', 'MEDIUM', 'HARD')),
    description TEXT NOT NULL,
    input_format TEXT,
    output_format TEXT,
    constraints TEXT,
    time_limit_ms INT DEFAULT 2000,
    memory_limit_mb INT DEFAULT 256,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE submissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    problem_id UUID REFERENCES problems(id) ON DELETE CASCADE,
    language VARCHAR(10) CHECK (language IN ('JAVA', 'CPP')),
    code_content TEXT NOT NULL,
    status VARCHAR(30) CHECK (status IN ('ACCEPTED', 'WRONG_ANSWER', 'TIME_LIMIT_EXCEEDED', 'COMPILATION_ERROR', 'RUNTIME_ERROR')),
    execution_time_ms INT,
    memory_used_kb INT,
    independence_score NUMERIC(5,2),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE user_topic_skills (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    topic_name VARCHAR(100) NOT NULL,
    mastery_percentage NUMERIC(5,2) DEFAULT 0.00,
    confidence_score NUMERIC(5,2) DEFAULT 0.00,
    independent_solves_count INT DEFAULT 0,
    ai_assisted_solves_count INT DEFAULT 0,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, topic_name)
);
```

---

# 8. Multi-Phase Roadmap

* **Phase 1 (Current Focus)**: Coding Platform Core (IDE Workspace, Java/C++ Execution Engine, Test Case Judge, History).
* **Phase 2**: AURA Socratic Intelligence & Intention-Implementation Alignment (IIA).
* **Phase 3**: Independence Metric, Longitudinal Skill Graph & Dashboard.
* **Phase 4**: Voice Interaction (STT) & Social Chat / WebRTC Calls.
* **Phase 5**: Multi-User Collaborative Coding, Leaderboards & Admin System.
