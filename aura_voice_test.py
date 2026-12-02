import json
import requests
import streamlit as st
import streamlit.components.v1 as components

API_BASE = "http://localhost:5000"

st.set_page_config(page_title="AURA Live Voice Call Testbench", page_icon="📞", layout="wide")
st.title("📞 AURA — Multilingual Live Voice Call & IIA Testbench")
st.caption("Auto-wakes on 'Hi AURA' • Understands English, Hindi & Hinglish via Gemini Audio • Concise Socratic + IIA replies")

with st.sidebar:
    st.header("System Status")
    try:
        health = requests.get(f"{API_BASE}/api/health", timeout=3).json()
        key_status = requests.get(f"{API_BASE}/api/aura/ai-key-status", timeout=3).json()
        st.success(f"Backend: {health.get('status', 'ok').upper()}")
        if key_status.get("hasApiKey"):
            st.info(f"Gemini Key: {key_status.get('keyPreview')}")
    except Exception as e:
        st.error(f"Backend unreachable: {e}")

    user_name = st.text_input("Your Name", value="Saanvi")
    problem_slug = st.text_input("Problem Slug", value="valid-parentheses-with-wildcards")
    language = st.selectbox("Language", ["JAVA", "CPP"])

col1, col2 = st.columns([1, 1.15])

with col1:
    st.subheader("1. Your Workspace Code")
    code = st.text_area(
        "Editor Code",
        height=260,
        value=(
            "class Solution {\n"
            "  public boolean isValid(String s) {\n"
            "    Stack<Character> st = new Stack<>();\n"
            "    for (char c : s.toCharArray()) {\n"
            "      if (c == '(') st.push(')');\n"
            "    }\n"
            "    return st.isEmpty();\n"
            "  }\n"
            "}"
        ),
    )

with col2:
    st.subheader("2. Say 'Hi AURA' to Start (English / Hindi / Hinglish)")
    cfg = json.dumps({
        "problemSlug": problem_slug,
        "language": language,
        "code": code,
        "userName": user_name,
    })

    live_call_html = f"""
    <div style="font-family: system-ui, sans-serif; background:#0f172a; color:#f8fafc; padding:16px; border-radius:14px; border:1px solid #334155;">
      <div style="display:flex; flex-wrap:wrap; gap:8px; margin-bottom:10px; align-items:center;">
        <button id="btnUnlock" onclick="enableAutoWake()" style="padding:9px 16px; border-radius:22px; border:none; background:#6366f1; color:#fff; font-weight:700; cursor:pointer;">🎙️ Arm Mic (Auto-Listen for "Hi AURA")</button>
        <button id="btnScreen" onclick="toggleScreen()" style="padding:8px 14px; border-radius:22px; border:1px solid #475569; background:#1e293b; color:#93c5fd; font-weight:600; cursor:pointer;">🖥️ See My Screen</button>
        <button onclick="bargeIn(true)" style="padding:8px 14px; border-radius:22px; border:1px solid #475569; background:#1e293b; color:#f8fafc; font-weight:600; cursor:pointer;">✋ Stop AURA</button>
        <button onclick="endCall()" style="padding:8px 14px; border-radius:22px; border:none; background:#ef4444; color:#fff; font-weight:600; cursor:pointer;">End</button>
      </div>
      <div id="status" style="font-size:13px; color:#fbbf24; margin-bottom:6px;">Status: Starting auto-wake for "Hi AURA"... (click once anywhere if browser asks mic permission)</div>
      <div id="iia" style="font-size:12px; color:#34d399; margin-bottom:8px;"></div>
      <div id="log" style="background:#020617; border:1px solid #1e293b; border-radius:10px; padding:12px; height:330px; overflow-y:auto; font-size:13.5px; line-height:1.5;"></div>
    </div>

    <script>
      const CFG = {cfg};
      let ws = null, wakeRec = null, callLive = false;
      let micStream = null, audioCtx = null, analyser = null, recorder = null;
      let chunks = [], isRec = false, speechStart = 0, lastVoice = 0, noiseFloor = 10;
      let playing = false, thinking = false, audioQueue = [], curAudio = null;
      let screenStream = null, screenVideo = null, activeTurn = 0, curAiSpan = null;

      const statusEl = document.getElementById('status');
      const iiaEl = document.getElementById('iia');
      const logEl = document.getElementById('log');

      function addLine(who, text, color) {{
        const d = document.createElement('div');
        d.style.marginBottom = '10px';
        d.innerHTML = `<strong style="color:${{color}}">${{who}}:</strong> <span></span>`;
        d.querySelector('span').textContent = text;
        logEl.appendChild(d);
        logEl.scrollTop = logEl.scrollHeight;
        return d.querySelector('span');
      }}

      function ensureWs() {{
        return new Promise((resolve, reject) => {{
          if (ws && ws.readyState === 1) return resolve(ws);
          ws = new WebSocket('ws://localhost:5000/aura-live');
          ws.onopen = () => resolve(ws);
          ws.onerror = () => reject(new Error('WebSocket failed'));
          ws.onmessage = (ev) => {{
            const m = JSON.parse(ev.data);
            if (m.type === 'transcript') {{
              addLine(CFG.userName || 'Saanvi', m.text, '#818cf8');
            }} else if (m.type === 'request_screen_snapshot') {{
              ws.send(JSON.stringify({{
                type: 'screen_snapshot', text: m.text,
                problemSlug: CFG.problemSlug, language: CFG.language, code: CFG.code,
                ttsMode: CFG.ttsMode, userName: CFG.userName, screenImageBase64: captureScreen()
              }}));
            }} else if (m.type === 'iia_update' && m.iia) {{
              iiaEl.textContent = `IIA Alignment: ${{m.iia.alignmentScore}}% | AST Loops: ${{m.iia.astMetrics.maxLoopDepth}} | DS: [${{(m.iia.astMetrics.dataStructuresDetected || []).join(', ')}}]`;
            }} else if (m.type === 'silence_ignored') {{
              thinking = false;
              statusEl.textContent = 'Status: Listening (English / Hindi / Hinglish)...';
            }} else if (m.type === 'ai_meta') {{
              activeTurn = m.turnId;
              curAiSpan = addLine('AURA', '', '#34d399');
            }} else if (m.type === 'ai_text_delta' && m.turnId === activeTurn && curAiSpan) {{
              curAiSpan.textContent += m.delta;
              logEl.scrollTop = logEl.scrollHeight;
            }} else if (m.type === 'ai_sentence' && m.turnId === activeTurn) {{
              audioQueue.push({{ text: m.text, b64: m.audioBase64 || null, mime: m.mimeType || 'audio/mpeg' }});
              playNext();
            }} else if (m.type === 'ai_turn_done' && m.turnId === activeTurn) {{
              if (curAiSpan && m.fullText) curAiSpan.textContent = m.fullText;
            }} else if (m.type === 'error') {{
              thinking = false;
              statusEl.textContent = 'Error: ' + m.error;
            }}
          }};
        }});
      }}

      function bargeIn(notify) {{
        audioQueue = []; playing = false; thinking = false;
        if (window.speechSynthesis) try {{ window.speechSynthesis.cancel(); }} catch {{}}
        if (curAudio) {{ try {{ curAudio.pause(); curAudio.src = ''; }} catch {{}} curAudio = null; }}
        if (notify && ws && ws.readyState === 1) ws.send(JSON.stringify({{ type: 'barge_in' }}));
        if (callLive) statusEl.textContent = 'Status: Listening (English / Hindi / Hinglish)...';
      }}

      function playNext() {{
        if (playing) return;
        const item = audioQueue.shift();
        if (!item) {{
          setTimeout(() => {{
            playing = false; thinking = false;
            if (callLive) statusEl.textContent = 'Status: Listening — speak your full sentence in English, Hindi, or Hinglish...';
          }}, 450);
          return;
        }}
        playing = true;
        statusEl.textContent = 'Status: AURA speaking...';
        const done = () => {{ playing = false; playNext(); }};
        if (item.b64) {{
          const a = new Audio(`data:${{item.mime}};base64,${{item.b64}}`);
          a.playbackRate = 1.12;
          curAudio = a; a.onended = done; a.onerror = done; a.play().catch(done);
        }} else if (item.text && window.speechSynthesis) {{
          const cleanSpeech = item.text.replace(/[*_`#>]/g, '').replace(/\\$/g, '');
          const u = new SpeechSynthesisUtterance(cleanSpeech);
          const voices = window.speechSynthesis.getVoices();
          const hasHindi = /[\\u0900-\\u097F]/.test(cleanSpeech);
          u.lang = hasHindi ? 'hi-IN' : 'en-IN';
          const pref = hasHindi
            ? (voices.find(v => /hi-IN|Hindi|Swara|Hemant|Kalpana|Google हिन्दी/i.test(v.name + ' ' + v.lang)) || voices[0])
            : (voices.find(v => /en-IN|India|Neerja|Ravi|Google.*English/i.test(v.name + ' ' + v.lang)) || voices[0]);
          if (pref) u.voice = pref;
          u.rate = 1.14; u.onend = done; u.onerror = done;
          window.speechSynthesis.speak(u);
        }} else done();
      }}

      function captureScreen() {{
        if (!screenVideo || !screenStream || screenVideo.readyState < 2) return null;
        const c = document.createElement('canvas');
        const scale = Math.min(1, 1024 / (screenVideo.videoWidth || 1024));
        c.width = Math.round((screenVideo.videoWidth || 1024) * scale);
        c.height = Math.round((screenVideo.videoHeight || 576) * scale);
        c.getContext('2d').drawImage(screenVideo, 0, 0, c.width, c.height);
        return c.toDataURL('image/jpeg', 0.72);
      }}

      async function sendAudioTurn(blob, mime) {{
        thinking = true;
        statusEl.textContent = 'Status: Understanding your voice & checking AST/IIA...';
        const b64 = await new Promise((res, rej) => {{
          const r = new FileReader(); r.onloadend = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob);
        }});
        const sock = await ensureWs();
        sock.send(JSON.stringify({{
          type: 'turn', audioBase64: b64, mimeType: mime,
          problemSlug: CFG.problemSlug, language: CFG.language, code: CFG.code,
          ttsMode: CFG.ttsMode, userName: CFG.userName, screenAvailable: !!screenStream
        }}));
      }}

      async function sendTextTurn(txt) {{
        thinking = true;
        addLine(CFG.userName || 'Saanvi', txt, '#818cf8');
        statusEl.textContent = 'Status: AURA is thinking...';
        const sock = await ensureWs();
        sock.send(JSON.stringify({{
          type: 'turn', text: txt,
          problemSlug: CFG.problemSlug, language: CFG.language, code: CFG.code,
          ttsMode: CFG.ttsMode, userName: CFG.userName, screenAvailable: !!screenStream
        }}));
      }}

      async function startVadCall(initialText) {{
        if (wakeRec) {{ try {{ wakeRec.onend = null; wakeRec.abort(); }} catch {{}} wakeRec = null; }}
        await ensureWs();
        if (!micStream) {{
          micStream = await navigator.mediaDevices.getUserMedia({{ audio: {{ echoCancellation:true, noiseSuppression:true, autoGainControl:true }} }});
          audioCtx = new (window.AudioContext || window.webkitAudioContext)();
          analyser = audioCtx.createAnalyser(); analyser.fftSize = 512;
          audioCtx.createMediaStreamSource(micStream).connect(analyser);
        }}
        callLive = true;
        document.getElementById('btnUnlock').textContent = '🟢 Live Call Active';
        statusEl.textContent = 'Status: Listening — speak in English, Hindi, or Hinglish...';
        if (initialText) sendTextTurn(initialText);

        const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : 'audio/webm';
        const buf = new Uint8Array(analyser.frequencyBinCount);

        const stopSeg = () => {{
          if (!isRec) return;
          isRec = false;
          if (recorder && recorder.state !== 'inactive') recorder.stop();
        }};
        const startSeg = () => {{
          if (isRec || !micStream) return;
          isRec = true; speechStart = Date.now(); lastVoice = Date.now();
          statusEl.textContent = '🔴 Hearing your full sentence... (keep talking)';
          recorder = new MediaRecorder(micStream, {{ mimeType: mime }});
          chunks = [];
          recorder.ondataavailable = e => {{ if (e.data && e.data.size > 0) chunks.push(e.data); }};
          recorder.onstop = () => {{
            const dur = Date.now() - speechStart;
            const blob = new Blob(chunks, {{ type: mime }});
            if (dur >= 450 && blob.size > 1500 && callLive) sendAudioTurn(blob, mime);
            else if (callLive && !playing && !thinking) statusEl.textContent = 'Status: Listening...';
          }};
          recorder.start();
        }};

        (function vadLoop() {{
          if (!callLive || !analyser) return;
          analyser.getByteFrequencyData(buf);
          const avg = buf.reduce((a,b)=>a+b,0) / buf.length;
          if (!playing && !thinking) {{
            const thresh = Math.max(18, noiseFloor + 9);
            const now = Date.now();
            if (avg > thresh) {{
              lastVoice = now;
              if (!isRec) startSeg();
            }} else {{
              if (!isRec) noiseFloor = noiseFloor * 0.96 + avg * 0.04;
              else if (now - lastVoice > 1650) stopSeg();
            }}
          }}
          requestAnimationFrame(vadLoop);
        }})();
      }}

      function enableAutoWake() {{
        const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SR) {{ startVadCall(null); return; }}
        if (wakeRec) {{ try {{ wakeRec.onend = null; wakeRec.abort(); }} catch {{}} }}
        wakeRec = new SR();
        wakeRec.continuous = true; wakeRec.interimResults = true; wakeRec.lang = 'en-IN';
        wakeRec.onresult = (ev) => {{
          if (callLive) return;
          for (let i = ev.resultIndex; i < ev.results.length; i++) {{
            const t = (ev.results[i][0]?.transcript || '').trim();
            const m = t.match(/\\b(?:hi|hey|hello|ok|okay)?\\s*(?:aura|ara|ora)\\b[,:\\s]*(.*)/i);
            if (m) {{
              startVadCall((m[1] || '').trim() || 'Hi AURA');
              return;
            }}
          }}
        }};
        wakeRec.onend = () => {{ if (!callLive && wakeRec) try {{ wakeRec.start(); }} catch {{}} }};
        try {{
          wakeRec.start();
          statusEl.textContent = 'Status: Standby — say "Hi AURA" anytime!';
          document.getElementById('btnUnlock').textContent = '👂 Standby for "Hi AURA"';
        }} catch {{
          statusEl.textContent = 'Status: Click "Arm Mic" once to grant browser mic access.';
        }}
      }}

      function endCall() {{
        callLive = false; isRec = false; bargeIn(true);
        if (micStream) {{ micStream.getTracks().forEach(t=>t.stop()); micStream = null; }}
        analyser = null;
        document.getElementById('btnUnlock').textContent = '🎙️ Arm Mic (Auto-Listen for "Hi AURA")';
        enableAutoWake();
      }}

      async function toggleScreen() {{
        const btn = document.getElementById('btnScreen');
        if (screenStream) {{ screenStream.getTracks().forEach(t=>t.stop()); screenStream = null; btn.textContent = '🖥️ See My Screen'; return; }}
        screenStream = await navigator.mediaDevices.getDisplayMedia({{ video: true, audio: false }});
        screenVideo = document.createElement('video'); screenVideo.muted = true; screenVideo.srcObject = screenStream;
        await screenVideo.play(); btn.textContent = '👁️ Watching Screen';
      }}

      // Auto-arm on load!
      enableAutoWake();
    </script>
    """
    components.html(live_call_html, height=520)
