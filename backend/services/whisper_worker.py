import base64
import io
import json
import os
import re
import sys
import warnings

os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")
warnings.filterwarnings("ignore")

import av
import numpy as np
from faster_whisper import WhisperModel

MODEL_SIZE = os.environ.get("AURA_WHISPER_MODEL", "tiny")
CPU_THREADS = int(os.environ.get("AURA_WHISPER_THREADS", "8"))

_model = None


def get_model():
    global _model
    if _model is None:
        _model = WhisperModel(
            MODEL_SIZE,
            device="cpu",
            compute_type="int8",
            cpu_threads=CPU_THREADS,
            num_workers=1,
        )
        # Warm CTranslate2 kernels with 0.5s low-amplitude noise
        rng = np.random.default_rng(42)
        warm = (rng.normal(0, 0.001, 8000)).astype(np.float32)
        list(_model.transcribe(warm, beam_size=1, vad_filter=False, max_new_tokens=16)[0])
    return _model


def decode_audio_bytes(raw_bytes: bytes, sr: int = 16000) -> np.ndarray:
    bio = io.BytesIO(raw_bytes)
    with av.open(bio) as container:
        audio_streams = [s for s in container.streams if s.type == "audio"]
        if not audio_streams:
            return np.zeros(0, dtype=np.float32)
        resampler = av.AudioResampler(format="flt", layout="mono", rate=sr)
        chunks = []
        for frame in container.decode(audio_streams[0]):
            for rf in resampler.resample(frame):
                chunks.append(rf.to_ndarray().reshape(-1))
        for rf in resampler.resample(None):
            chunks.append(rf.to_ndarray().reshape(-1))
    if not chunks:
        return np.zeros(0, dtype=np.float32)
    return np.concatenate(chunks).astype(np.float32)


def transcribe_one(req: dict):
    rid = req["id"]
    b64 = req.get("b64", "")
    try:
        raw_bytes = base64.b64decode(b64)
        audio = decode_audio_bytes(raw_bytes, sr=16000)
        if audio.size < 3200:
            sys.stdout.write(json.dumps({"id": rid, "ok": True, "transcript": "[SILENCE]", "rms": 0.0}) + "\n")
            sys.stdout.flush()
            return

        rms = float(np.sqrt(np.mean(audio * audio)))
        peak = float(np.max(np.abs(audio)))
        if rms < 0.004 and peak < 0.025:
            sys.stdout.write(json.dumps({"id": rid, "ok": True, "transcript": "[SILENCE]", "rms": rms}) + "\n")
            sys.stdout.flush()
            return

        model = get_model()
        # Restrict language detection strictly to English vs Hindi so Urdu/Chinese/etc. are never selected
        detected_lang, lang_prob, all_probs = model.detect_language(audio)
        p_map = dict(all_probs) if all_probs else {}
        p_en = float(p_map.get("en", 0.0))
        p_hi = float(p_map.get("hi", 0.0)) + float(p_map.get("ur", 0.0))
        chosen_lang = "hi" if p_hi > p_en or detected_lang in ("hi", "ur", "ne", "pa", "mr", "bn", "gu", "ar", "fa", "zh", "ja", "ko") else "en"
        chosen_prob = round(p_hi if chosen_lang == "hi" else p_en, 3)

        segments, info = model.transcribe(
            audio,
            language=chosen_lang,
            initial_prompt="नमस्ते ऑरा, कोडिंग।" if chosen_lang == "hi" else "Hi AURA, Two Sum, code.",
            beam_size=1,
            best_of=1,
            vad_filter=False,
            condition_on_previous_text=False,
            repetition_penalty=1.18,
            no_repeat_ngram_size=3,
            max_new_tokens=64,
            compression_ratio_threshold=2.2,
            no_speech_threshold=0.6,
            temperature=0.0,
        )
        seg_list = list(segments)
        kept = [s.text.strip() for s in seg_list if s.text.strip() and getattr(s, "no_speech_prob", 0.0) < 0.72]
        text = " ".join(kept).strip()

        if not text:
            text = "[SILENCE]"

        out = {
            "id": rid,
            "ok": True,
            "transcript": text,
            "language": chosen_lang,
            "languageProb": chosen_prob,
            "model": MODEL_SIZE,
            "rms": round(rms, 4),
        }
    except Exception as e:
        out = {"id": rid, "ok": False, "error": str(e)}
    sys.stdout.write(json.dumps(out) + "\n")
    sys.stdout.flush()


def main():
    # Preload Whisper on startup
    try:
        get_model()
    except Exception:
        pass

    while True:
        line = sys.stdin.readline()
        if not line:
            break
        line = line.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
            transcribe_one(req)
        except Exception:
            pass


if __name__ == "__main__":
    main()
