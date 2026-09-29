# AURA Coding Platform — 3-Developer Work Division Plan

This document defines the exact modular task division, code ownership, file structures, and API data contracts for **3 developers** building the core **AURA Coding Platform**.

---

```
                        +-----------------------------------------+
                        |        AURA CODING PLATFORM             |
                        +--------------------+--------------------+
                                             |
            +--------------------------------+--------------------------------+
            |                                |                                |
            v                                v                                v
 +-----------------------+        +-----------------------+        +-----------------------+
 |       PERSON 1        |        |       PERSON 2        |        |       PERSON 3        |
 |  Frontend UI & IDE    |        | Compiler & Execution  |        | Judge Engine &        |
 |  Workspace Specialist |        | Sandbox Engineer      |        | Problem Dataset Lead  |
 +-----------------------+        +-----------------------+        +-----------------------+
```

---

## 👤 PERSON 1: Frontend UI & IDE Workspace Specialist

### 🎯 Primary Goal
Build the client-side user workspace interface, Monaco code editor integration, language selector, execution console, test case results UI, auto-save state, and submission history views.

### 📁 Primary File & Module Ownership
```
src/
├── components/
│   ├── workspace/
│   │   ├── WorkspaceLayout.jsx      # Split-pane container layout
│   │   ├── ProblemViewPane.jsx      # Problem description, rules, examples
│   │   ├── CodeEditorPane.jsx       # Monaco Editor wrapper for Java/C++
│   │   ├── ExecutionConsole.jsx     # Console tabs, stdout/stderr display
│   │   ├── TestCaseResultBadges.jsx # Passed/Failed test case cards & execution metrics
│   │   ├── SubmissionHistoryModal.jsx# Past submission logs and code restore
│   │   └── LanguageSelector.jsx     # Java / C++ dropdown & template switcher
│   └── common/
│       ├── HeaderNavbar.jsx         # App bar, auto-save indicator
│       └── StatusBadge.jsx          # Verdict badge (Accepted, Wrong Answer, etc.)
└── hooks/
    ├── useAutoSave.js               # Debounced code auto-saver local hook
    └── useExecution.js              # Hook handling API calls to backend compiler
```

### 📋 Detailed Task Breakdown
1. **Split-Pane IDE Layout**:
   * Create a 3-panel responsive layout: Problem Description (Left), Code Editor (Top-Right), Execution Results Console (Bottom-Right).
2. **Monaco Editor Integration**:
   * Configure Monaco Editor with **Java** and **C++** syntax highlighting, line numbers, and VS-Dark theme.
   * Provide clean starter boilerplate templates when switching between Java and C++.
3. **Action Controls & Toolbar**:
   * Implement **[Run Code]** button (executes visible sample test cases).
   * Implement **[Submit Code]** button (evaluates hidden test cases).
   * Implement auto-save indicator (*"Saved 2s ago"*).
4. **Console Result Viewers**:
   * Render verdict status cards (`Accepted`, `Wrong Answer`, `Time Limit Exceeded`, `Compilation Error`, `Runtime Error`).
   * Display execution metrics (Runtime in ms, Memory in MB).
   * Render line-by-line output diff between expected output and actual stdout.
5. **Submission History Modal**:
   * Render past user attempts per problem, showing timestamps, verdicts, runtime, and a button to reload previous code into the editor.

---

## 👤 PERSON 2: Backend Compiler & Sandbox Execution Engineer

### 🎯 Primary Goal
Build the Node.js/Express execution backend, `javac` (Java) and `g++` (C++) background compiler execution pipelines, sandboxed process runner, timeout guards, and resource limits.

### 📁 Primary File & Module Ownership
```
backend/
├── server.js                        # Express server entry point & middleware
├── routes/
│   └── executionRoutes.js           # /api/run and /api/submit endpoints
├── compilers/
│   ├── javaRunner.js                # Java compilation (javac) & process runner
│   ├── cppRunner.js                 # C++ compilation (g++) & process runner
│   └── processExecutor.js           # Generic process wrapper with timeout guards
└── utils/
    ├── tempFileManager.js          # Isolated temp directory reader/writer
    └── resourceLimits.js            # Memory and CPU time cap enforcement
```

### 📋 Detailed Task Breakdown
1. **Express API Infrastructure**:
   * Build API routes: `POST /api/run` (sample test case execution) and `POST /api/submit` (full test suite execution).
2. **Java Compiler Pipeline (`javac` + `java`)**:
   * Write source code to isolated temp file (`Main.java`).
   * Compile using `javac Main.java`.
   * Run compiled class using `java Main` with stdin piping.
3. **C++ Compiler Pipeline (`g++`)**:
   * Write source code to isolated temp file (`main.cpp`).
   * Compile using `g++ -O2 -std=c++20 main.cpp -o main.exe`.
   * Run generated binary with stdin piping.
4. **Sandbox Limits & Safety**:
   * Enforce **2.0-second CPU Execution Timeout** to terminate infinite loops safely.
   * Enforce **256 MB Memory Cap**.
   * Capture `stdout`, `stderr`, and detailed compilation error output.
5. **Execution Metric Recorder**:
   * Measure precise wall-clock execution time in milliseconds (`ms`) and process memory consumption (`MB`).

---

## 👤 PERSON 3: Judge System, Test Case Engine & Problem Dataset Lead

### 🎯 Primary Goal
Define the Problem Dataset schema, construct the dataset loader utility, implement output normalization and text diff evaluation logic, classify verdicts, and store submission logs.

### 📁 Primary File & Module Ownership
```
backend/
├── dataset/
│   ├── problems.json                # Problem database seed file (100 problems taxonomy)
│   └── datasetLoader.js             # Automated dataset import & validation script
├── judge/
│   ├── outputComparer.js            # Output normalization & diff evaluator
│   └── verdictClassifier.js         # Verdict logic (AC, WA, TLE, CE, RE)
├── routes/
│   └── problemRoutes.js             # /api/problems and /api/problems/:slug endpoints
└── models/
    ├── ProblemStore.js              # Problem querying service
    └── SubmissionStore.js           # User submission history store
```

### 📋 Detailed Task Breakdown
1. **Problem Schema & Dataset Loader**:
   * Define standardized problem schema (Title, Slug, Difficulty, Category Tags, Description, Constraints, Input/Output format, Sample Cases, Secret Cases).
   * Write automated JSON dataset importer (`datasetLoader.js`) so custom coding problem datasets can be imported seamlessly.
2. **Output Comparison / Diff Engine**:
   * Build text comparison utility (`outputComparer.js`) that strips trailing whitespace/newlines, normalizes carriage returns, and checks output accuracy.
3. **Verdict Classification System**:
   * Classify execution output into standardized verdicts:
     * `ACCEPTED` (All test cases match expected output)
     * `WRONG_ANSWER` (Output mismatch)
     * `COMPILATION_ERROR` (Compiler errors returned from Person 2)
     * `TIME_LIMIT_EXCEEDED` (Process timed out in Person 2)
     * `RUNTIME_ERROR` (Unhandled exception or process exit code != 0)
4. **Submission Storage Manager**:
   * Persist submission records (Problem ID, Code, Language, Verdict, Execution Time, Memory Used, Timestamp).
   * Expose API endpoint `GET /api/submissions/:problemId` for Person 1's submission history tab.

---

## 🤝 Integration Contracts & API Data Specifications

### Endpoint 1: Run Code against Sample Test Cases
`POST /api/run`

**Request Payload (Sent by Person 1 to Person 2)**:
```json
{
  "problemSlug": "two-sum",
  "language": "JAVA",
  "code": "import java.util.*;\npublic class Main {\n  public static void main(String[] args) {\n    // user code\n  }\n}"
}
```

**Response Payload (Returned by Person 2 & 3 to Person 1)**:
```json
{
  "verdict": "ACCEPTED",
  "executionTimeMs": 14,
  "memoryUsedKb": 18420,
  "testCaseResults": [
    {
      "testCaseIndex": 1,
      "passed": true,
      "input": "4\n2 7 11 15\n9",
      "expectedOutput": "0 1",
      "actualOutput": "0 1"
    }
  ],
  "compilerOutput": ""
}
```

---

### Endpoint 2: Submit Code against Secret Test Suite
`POST /api/submit`

**Request Payload (Sent by Person 1 to Person 2 & 3)**:
```json
{
  "problemSlug": "two-sum",
  "language": "CPP",
  "code": "#include <iostream>\nusing namespace std;\nint main() { return 0; }"
}
```

**Response Payload (Returned by Person 2 & 3 to Person 1)**:
```json
{
  "submissionId": "sub_981247",
  "verdict": "ACCEPTED",
  "totalTestCases": 15,
  "passedCount": 15,
  "executionTimeMs": 8,
  "memoryUsedKb": 4120,
  "submittedAt": "2026-09-28T22:55:00Z"
}
```

---

## 📅 Team Synchronization Milestones

* **Milestone 1**: Person 3 publishes problem schema & seed dataset; Person 2 completes `javac` & `g++` compilation runners.
* **Milestone 2**: Person 1 connects Monaco Editor and Language Switcher to `/api/run` backend.
* **Milestone 3**: Person 3 integrates Output Diff Engine & Verdict Classifier; Person 1 connects Test Case Cards & Verdict Badges.
* **Milestone 4**: End-to-end testing with sample Java and C++ submissions. Ready for presentation!
