# AURA Integrated Platform — Detailed Task Specification for Person 1 & Person 3

This specification provides the complete modular task breakdown, UI mock specifications, backend endpoints, database schemas, and integration points for **Person 1** and **Person 3**.

---

## 👤 PERSON 1: Frontend UI/UX, IDE Workspace & AURA Integration Specialist

### 🎯 Primary Goal
Build the entire client-side user interface including the **Login/Auth System**, the integrated **AURA Panel** (Talk with AI & Talk with Friend), **Voice Message Recorder/Player UI**, and **Screen Share Video Container** within the existing coding platform layout.

---

### 📁 Primary File Ownership
```
src/
├── components/
│   ├── auth/
│   │   ├── AuthModal.jsx             # Login & Sign-Up Modal (Email/Password + Google Sign-In)
│   │   └── UserProfileMenu.jsx       # Header user avatar, online status badge & dropdown
│   ├── aura/
│   │   ├── AuraMainPanel.jsx         # Collapsible AURA panel (Tabs: Talk with AI | Talk with Friend)
│   │   ├── TalkWithAiPane.jsx        # AI chat thread, context toggle chips, text prompt input
│   │   ├── TalkWithFriendPane.jsx    # Friend list, live online badges, session request trigger
│   │   ├── SessionRequestModal.jsx   # Incoming session request toast ([Accept] / [Decline])
│   │   ├── ActiveSessionHeader.jsx   # Connected session status bar, timer & [End Session] button
│   │   ├── VoiceMessageRecorder.jsx  # Audio recording controls (Record, Stop, Preview, Send)
│   │   ├── VoiceMessagePlayer.jsx    # Voice bubble card (Play/Pause button, timeline, timestamp)
│   │   └── ScreenShareViewer.jsx     # Remote screen video player with full-screen toggle
│   └── workspace/
│       ├── HeaderNavbar.jsx          # Updated to include Auth button & AURA toggle dock button
│       └── WorkspaceLayout.jsx       # Updated to host sliding AURA panel
└── hooks/
    └── useAuth.js                    # Auth context hook for managing JWT token & user profile
```

---

### 📋 Detailed Tasks for Person 1

#### 1. Authentication & Login UI (`src/components/auth/`)
* **Login & Sign-Up Modal (`AuthModal.jsx`)**:
  - Modal overlay supporting tab switching between **Login** and **Sign Up**.
  - Form fields: Full Name (sign-up), Email Address, Password.
  - **"Continue with Google"** button for quick OAuth sign-in.
  - Submits to Person 3's `/api/auth/login` and `/api/auth/register` endpoints.
  - Persists JWT token & profile in `localStorage` via `useAuth.js` hook.
* **User Profile Menu (`UserProfileMenu.jsx`)**:
  - Renders in top navbar: User Avatar icon, User Full Name, and a green **Online** status dot.
  - Dropdown options: "My Profile", "Settings", "Logout".

#### 2. Main AURA Integrated Interface (`src/components/aura/AuraMainPanel.jsx`)
* Create a sliding drawer panel docked on the right side of Monaco Code Editor.
* Header contains two tabs:
  - 🤖 **Talk with AI**
  - 👥 **Talk with Friend**
* Minimize / Expand toggle button in workspace header.

#### 3. Feature 1 — Talk with AI UI (`TalkWithAiPane.jsx`)
* Chat conversation feed showing user questions and AI explanations.
* Input area with **Context Selection Chips**:
  - `[x] Include Current Code`
  - `[x] Include Console Error Output`
* **Text-Only Requirement**: Format responses using Markdown (code blocks, bold highlights). Do **NOT** auto-play speech audio.

#### 4. Feature 2 — Talk with Friend UI (`TalkWithFriendPane.jsx`)
* **Friend List**: Displays added friends with real-time presence (Green dot for online, gray for offline).
* **"Start Session" Button**: Clicking a friend triggers Person 2's `sendSessionRequest(friendId)`.
* **Incoming Request Toast (`SessionRequestModal.jsx`)**:
  - Banner notification: `"[Friend Name] wants to start a collaboration session with you."`
  - Action buttons: **[Accept]** and **[Decline]**.
* **Active Session Bar (`ActiveSessionHeader.jsx`)**: Displays friend's avatar, live session timer, and **[End Session]** button.

#### 5. Voice Messaging UI Components
* **Recorder (`VoiceMessageRecorder.jsx`)**:
  - Microphone button (Record / Stop).
  - Live recording timer display (`00:05`).
  - Audio playback preview bar before clicking **[Send Voice Message]**.
  - Connects to Person 2's `useVoiceRecorder` hook.
* **Player (`VoiceMessagePlayer.jsx`)**:
  - Renders incoming voice message bubble.
  - Contains **Sender Name**, **Timestamp**, **Duration**, audio waveform/progress line, and **[▶ Play / ⏸ Pause]** button.

#### 6. Screen Sharing View (`ScreenShareViewer.jsx`)
* Toolbar controls: **[Share My Screen]**, **[Stop Screen Sharing]**.
* Video element rendering the remote friend's screen stream (using Person 2's `remoteStream` from `useWebRTC`).
* Includes Full-Screen expansion button.

---

## 👤 PERSON 3: AI Engine, Auth REST APIs, Database Schemas & Judge Lead

### 🎯 Primary Goal
Implement backend authentication endpoints, database stores (Users, Friends, Collaboration Sessions, Voice Metadata), the **Talk with AI** Socratic LLM engine, and REST endpoints.

---

### 📁 Primary File Ownership
```
backend/
├── routes/
│   ├── authRoutes.js                 # POST /api/auth/register, POST /api/auth/login, POST /api/auth/google
│   ├── aiRoutes.js                   # POST /api/aura/talk-ai
│   ├── friendRoutes.js               # GET /api/friends, POST /api/friends/request, POST /api/friends/accept
│   └── sessionRoutes.js              # POST /api/sessions/create, GET /api/sessions/history
├── models/
│   ├── UserStore.js                  # User profile and authentication credentials store
│   ├── FriendStore.js                # Database relationship store for user friends
│   ├── SessionStore.js               # Collaboration session persistence store
│   └── VoiceMessageStore.js          # Audio metadata query service
├── services/
│   └── aiService.js                  # Socratic LLM Prompt Orchestrator (OpenAI / Gemini integration)
└── middleware/
    └── authMiddleware.js             # JWT authentication token verification guard
```

---

### 📋 Detailed Tasks for Person 3

#### 1. Authentication & JWT Engine (`backend/routes/authRoutes.js` & `models/UserStore.js`)
* **User Store (`UserStore.js`)**:
  - Entity schema: `userId`, `email`, `passwordHash`, `fullName`, `avatarUrl`, `createdAt`.
* **REST Endpoints**:
  - `POST /api/auth/register`: Hashes passwords, stores user, returns JWT token.
  - `POST /api/auth/login`: Validates credentials, returns signed JWT token + user profile.
  - `POST /api/auth/google`: Handles Google OAuth token authentication.
  - `GET /api/auth/me`: Decodes JWT token and returns current user payload.

#### 2. Auth Guard Middleware (`backend/middleware/authMiddleware.js`)
* Middleware to inspect `Authorization: Bearer <token>` header on protected routes.
* Rejects unauthorized requests with `401 Unauthorized`.

#### 3. Feature 1 — Talk with AI Engine (`backend/routes/aiRoutes.js` & `services/aiService.js`)
* **Endpoint**: `POST /api/aura/talk-ai`
* **Request Payload**:
  ```json
  {
    "problemSlug": "two-sum",
    "language": "JAVA",
    "code": "public class Main { ... }",
    "errorMessage": "java.lang.ArrayIndexOutOfBoundsException: Index 2 out of bounds for length 2",
    "userQuery": "Why am I getting an array index error?"
  }
  ```
* **AI Service Logic (`aiService.js`)**:
  - Formulates Socratic prompt: *"Analyze the provided user code, problem constraints, and compiler error. Guide the user step-by-step without giving out the complete direct code solution unless requested."*
  - Connects to LLM (OpenAI / Gemini / Anthropic API).
  - Returns **TEXT-ONLY** markdown string output.

#### 4. Friends & Collaboration Session Models (`backend/models/`)
* **FriendStore (`models/FriendStore.js`)**:
  - Endpoints: `GET /api/friends`, `POST /api/friends/request`, `POST /api/friends/accept`.
  - Manages relationship pairs: `{ userId, friendId, status: 'ACCEPTED' | 'PENDING' }`.
* **SessionStore (`models/SessionStore.js`)**:
  - Manages collaboration records: `{ sessionId, requesterId, receiverId, status, startedAt, endedAt }`.

---

## 🤝 Integration Contracts Between Person 1, Person 2 & Person 3

### 1. Auth Login Endpoint (`POST /api/auth/login`)
* **Person 1 -> Person 3 Request**:
  ```json
  { "email": "saanvi@aura.dev", "password": "securepassword123" }
  ```
* **Person 3 -> Person 1 Response**:
  ```json
  {
    "success": true,
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6...",
    "user": { "userId": "usr_9912", "email": "saanvi@aura.dev", "fullName": "Saanvi Sharma", "avatar": "https://..." }
  }
  ```

### 2. Socket Auth Handshake (Person 1 -> Person 2)
```javascript
// Person 1 initializes Person 2's socket hook with token:
const { socket } = useSocket({
  userId: user.userId,
  username: user.fullName,
  autoConnect: true
});
```

### 3. Talk with AI Endpoint (`POST /api/aura/talk-ai`)
* **Person 1 -> Person 3 Request**:
  ```json
  {
    "problemSlug": "two-sum",
    "language": "JAVA",
    "code": "...",
    "errorMessage": "...",
    "userQuery": "Can you explain how hash map optimization works for two sum?"
  }
  ```
* **Person 3 -> Person 1 Response**:
  ```json
  {
    "success": true,
    "replyText": "Using a HashMap reduces time complexity from O(N^2) to O(N). As you iterate through `nums`, check if `target - nums[i]` exists in the map...",
    "timestamp": "2026-10-05T18:35:00Z"
  }
  ```

---

## 📅 Summary of Deliverables Checklist

| Person | Module | Status | Deliverables |
| :--- | :--- | :--- | :--- |
| **Person 1** | Auth UI | ⏳ Pending | `AuthModal.jsx`, `UserProfileMenu.jsx`, `useAuth.js` |
| **Person 1** | AURA Integrated Panel | ⏳ Pending | `AuraMainPanel.jsx`, `TalkWithAiPane.jsx`, `TalkWithFriendPane.jsx` |
| **Person 1** | Voice & Media UI | ⏳ Pending | `VoiceMessageRecorder.jsx`, `VoiceMessagePlayer.jsx`, `ScreenShareViewer.jsx` |
| **Person 2** | Real-Time Engine & WebRTC | ✅ **COMPLETED** | `socketServer.js`, `friendSessionHandler.js`, `webrtcSignaling.js`, `audioStorage.js`, `useSocket.js`, `useWebRTC.js`, `useVoiceRecorder.js` |
| **Person 3** | Auth APIs & Database | ⏳ Pending | `authRoutes.js`, `UserStore.js`, `authMiddleware.js`, `FriendStore.js` |
| **Person 3** | Talk with AI LLM Engine | ⏳ Pending | `aiRoutes.js`, `aiService.js` |

