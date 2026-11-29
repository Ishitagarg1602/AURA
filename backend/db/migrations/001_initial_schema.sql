-- AURA Platform — PostgreSQL 16 Initial Schema (11 Core Tables)
-- Migration: 001_initial_schema.sql

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Users
CREATE TABLE IF NOT EXISTS users (
    user_id         VARCHAR(64) PRIMARY KEY,
    email           VARCHAR(255) NOT NULL UNIQUE,
    password_hash   VARCHAR(255) NOT NULL,
    full_name       VARCHAR(150) NOT NULL,
    avatar_url      TEXT,
    role            VARCHAR(32) NOT NULL DEFAULT 'student',
    independence_avg NUMERIC(5,2) NOT NULL DEFAULT 100.00,
    total_score     INTEGER NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Problems
CREATE TABLE IF NOT EXISTS problems (
    problem_id      VARCHAR(64) PRIMARY KEY,
    slug            VARCHAR(160) NOT NULL UNIQUE,
    title           VARCHAR(255) NOT NULL,
    difficulty      VARCHAR(32) NOT NULL CHECK (difficulty IN ('Easy', 'Medium', 'Hard')),
    category_tags   JSONB NOT NULL DEFAULT '[]'::jsonb,
    description     TEXT NOT NULL,
    constraints_text TEXT,
    input_format    TEXT,
    output_format   TEXT,
    starter_code    JSONB NOT NULL DEFAULT '{}'::jsonb,
    time_limit_ms   INTEGER NOT NULL DEFAULT 2000,
    memory_limit_kb INTEGER NOT NULL DEFAULT 262144,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Test Cases
CREATE TABLE IF NOT EXISTS test_cases (
    test_case_id    SERIAL PRIMARY KEY,
    problem_id      VARCHAR(64) NOT NULL REFERENCES problems(problem_id) ON DELETE CASCADE,
    test_case_index INTEGER NOT NULL,
    input_data      TEXT NOT NULL,
    expected_output TEXT NOT NULL,
    is_sample       BOOLEAN NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (problem_id, test_case_index, is_sample)
);

-- 4. Submissions
CREATE TABLE IF NOT EXISTS submissions (
    submission_id       VARCHAR(64) PRIMARY KEY,
    user_id             VARCHAR(64) NOT NULL,
    problem_id          VARCHAR(64) NOT NULL,
    problem_slug        VARCHAR(160) NOT NULL,
    language            VARCHAR(16) NOT NULL CHECK (language IN ('JAVA', 'CPP')),
    code                TEXT NOT NULL,
    verdict             VARCHAR(32) NOT NULL,
    tests_passed        INTEGER NOT NULL DEFAULT 0,
    total_tests         INTEGER NOT NULL DEFAULT 0,
    execution_time_ms   INTEGER NOT NULL DEFAULT 0,
    memory_used_kb      INTEGER NOT NULL DEFAULT 0,
    compiler_output     TEXT DEFAULT '',
    independence_score  NUMERIC(5,2) NOT NULL DEFAULT 100.00,
    hint_tier_used      INTEGER NOT NULL DEFAULT 0,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Highlights
CREATE TABLE IF NOT EXISTS highlights (
    highlight_id    VARCHAR(64) PRIMARY KEY,
    session_id      VARCHAR(64) NOT NULL,
    user_id         VARCHAR(64) NOT NULL,
    problem_slug    VARCHAR(160) NOT NULL,
    line_start      INTEGER NOT NULL DEFAULT 1,
    line_end        INTEGER NOT NULL DEFAULT 1,
    color           VARCHAR(32) NOT NULL DEFAULT 'yellow',
    selected_text   TEXT NOT NULL,
    note            TEXT DEFAULT '',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Collaboration Sessions
CREATE TABLE IF NOT EXISTS collaboration_sessions (
    session_id      VARCHAR(64) PRIMARY KEY,
    problem_slug    VARCHAR(160) NOT NULL,
    host_user_id    VARCHAR(64) NOT NULL,
    guest_user_id   VARCHAR(64),
    status          VARCHAR(32) NOT NULL DEFAULT 'active',
    started_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ended_at        TIMESTAMPTZ
);

-- 7. Friendships
CREATE TABLE IF NOT EXISTS friendships (
    friendship_id   VARCHAR(64) PRIMARY KEY,
    requester_id    VARCHAR(64) NOT NULL,
    addressee_id    VARCHAR(64) NOT NULL,
    status          VARCHAR(32) NOT NULL DEFAULT 'pending',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (requester_id, addressee_id)
);

-- 8. Chat Messages
CREATE TABLE IF NOT EXISTS chat_messages (
    message_id      VARCHAR(64) PRIMARY KEY,
    session_id      VARCHAR(64) NOT NULL,
    sender_id       VARCHAR(64) NOT NULL,
    sender_name     VARCHAR(150) NOT NULL,
    message_text    TEXT NOT NULL,
    message_type    VARCHAR(32) NOT NULL DEFAULT 'text',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Voice Messages
CREATE TABLE IF NOT EXISTS voice_messages (
    voice_id        VARCHAR(64) PRIMARY KEY,
    session_id      VARCHAR(64) NOT NULL,
    sender_id       VARCHAR(64) NOT NULL,
    receiver_id     VARCHAR(64),
    file_path       TEXT NOT NULL,
    duration_sec    NUMERIC(6,2) DEFAULT 0,
    mime_type       VARCHAR(64) DEFAULT 'audio/webm',
    transcript      TEXT DEFAULT '',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. AI Progressive 5-Tier Hint Sessions
CREATE TABLE IF NOT EXISTS ai_hint_sessions (
    hint_session_id     VARCHAR(64) PRIMARY KEY,
    user_id             VARCHAR(64) NOT NULL,
    problem_slug        VARCHAR(160) NOT NULL,
    current_tier        INTEGER NOT NULL DEFAULT 0 CHECK (current_tier BETWEEN 0 AND 5),
    max_tier_unlocked   INTEGER NOT NULL DEFAULT 0 CHECK (max_tier_unlocked BETWEEN 0 AND 5),
    penalty_points      INTEGER NOT NULL DEFAULT 0,
    hints_history       JSONB NOT NULL DEFAULT '[]'::jsonb,
    stated_plan         TEXT DEFAULT '',
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, problem_slug)
);

-- 11. AI Proactive Code Alerts & IIA Evaluations
CREATE TABLE IF NOT EXISTS ai_code_alerts (
    alert_id            VARCHAR(64) PRIMARY KEY,
    user_id             VARCHAR(64) NOT NULL,
    problem_slug        VARCHAR(160) NOT NULL,
    language            VARCHAR(16) NOT NULL,
    alert_type          VARCHAR(64) NOT NULL,
    severity            VARCHAR(24) NOT NULL DEFAULT 'warning',
    message             TEXT NOT NULL,
    line_number         INTEGER,
    iia_alignment_score NUMERIC(5,2) DEFAULT 100.00,
    resolved            BOOLEAN NOT NULL DEFAULT FALSE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Performance Indexes
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_score ON users(total_score DESC);
CREATE INDEX IF NOT EXISTS idx_problems_slug ON problems(slug);
CREATE INDEX IF NOT EXISTS idx_problems_difficulty ON problems(difficulty);
CREATE INDEX IF NOT EXISTS idx_problems_tags ON problems USING GIN (category_tags);
CREATE INDEX IF NOT EXISTS idx_test_cases_problem ON test_cases(problem_id, is_sample);
CREATE INDEX IF NOT EXISTS idx_submissions_user_problem ON submissions(user_id, problem_slug, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_submissions_verdict ON submissions(verdict);
CREATE INDEX IF NOT EXISTS idx_highlights_session ON highlights(session_id, problem_slug);
CREATE INDEX IF NOT EXISTS idx_collab_sessions_status ON collaboration_sessions(status);
CREATE INDEX IF NOT EXISTS idx_chat_session_created ON chat_messages(session_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_voice_session ON voice_messages(session_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_ai_hints_user_problem ON ai_hint_sessions(user_id, problem_slug);
CREATE INDEX IF NOT EXISTS idx_ai_alerts_user_problem ON ai_code_alerts(user_id, problem_slug, created_at DESC);
