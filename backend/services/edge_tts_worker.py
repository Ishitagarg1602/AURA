import asyncio
import base64
import json
import sys
import edge_tts

async def synth_one(req):
    rid = req["id"]
    text = req["text"]
    voice = req.get("voice", "hi-IN-SwaraNeural")
    rate = req.get("rate", "+15%")
    try:
        comm = edge_tts.Communicate(text, voice, rate=rate)
        chunks = []
        async for chunk in comm.stream():
            if chunk["type"] == "audio":
                chunks.append(chunk["data"])
        audio_bytes = b"".join(chunks)
        out = {"id": rid, "ok": True, "b64": base64.b64encode(audio_bytes).decode("ascii")}
    except Exception as e:
        out = {"id": rid, "ok": False, "error": str(e)}
    sys.stdout.write(json.dumps(out) + "\n")
    sys.stdout.flush()

async def main():
    loop = asyncio.get_event_loop()
    while True:
        line = await loop.run_in_executor(None, sys.stdin.readline)
        if not line:
            break
        line = line.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
            await synth_one(req)
        except Exception:
            pass

if __name__ == "__main__":
    asyncio.run(main())
