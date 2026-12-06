import asyncio
import os
import shutil
import subprocess
import tarfile
import threading
import time
import urllib.request

import gradio as gr
import gradio.routes as gr_routes
import httpx
import spaces
import websockets
from starlette.responses import Response
from starlette.websockets import WebSocket, WebSocketDisconnect

ROOT_DIR = os.path.dirname(os.path.abspath(__file__))
NODE_DIR = "/tmp/node-v20.19.0-linux-x64"
NODE_TAR = "/tmp/node20.tar.xz"
NODE_URL = "https://nodejs.org/dist/v20.19.0/node-v20.19.0-linux-x64.tar.xz"
BACKEND_PORT = 5000
BACKEND_HTTP = f"http://127.0.0.1:{BACKEND_PORT}"
BACKEND_WS = f"ws://127.0.0.1:{BACKEND_PORT}"


def ensure_node20():
    """Ensure Node.js 20+ is on PATH without requiring root privileges."""
    node_bin = shutil.which("node")
    if node_bin:
        try:
            ver = subprocess.check_output([node_bin, "-v"], text=True).strip().lstrip("v")
            if int(ver.split(".")[0]) >= 20:
                return
        except Exception:
            pass

    bin_dir = os.path.join(NODE_DIR, "bin")
    if not os.path.exists(os.path.join(bin_dir, "node")):
        print("Downloading Node.js 20 LTS for AURA...")
        urllib.request.urlretrieve(NODE_URL, NODE_TAR)
        with tarfile.open(NODE_TAR, "r:xz") as tar:
            tar.extractall("/tmp")
        if os.path.exists(NODE_TAR):
            os.remove(NODE_TAR)

    os.environ["PATH"] = f"{bin_dir}:{os.environ.get('PATH', '')}"


def start_aura_node_backend():
    os.chdir(ROOT_DIR)
    ensure_node20()

    vite_bin = os.path.join(ROOT_DIR, "node_modules", ".bin", "vite")
    if not os.path.exists(vite_bin):
        print("Installing Node.js dependencies (including Vite build tools)...")
        build_env = os.environ.copy()
        build_env["NODE_ENV"] = "development"
        subprocess.check_call(["npm", "ci", "--include=dev"], cwd=ROOT_DIR, env=build_env)

    if not os.path.isfile(os.path.join(ROOT_DIR, "dist", "index.html")):
        print("Building AURA production frontend...")
        build_env = os.environ.copy()
        build_env["NODE_ENV"] = "development"
        subprocess.check_call(["npm", "run", "build"], cwd=ROOT_DIR, env=build_env)

    node_env = os.environ.copy()
    node_env["PORT"] = str(BACKEND_PORT)
    node_env["NODE_ENV"] = "production"

    print(f"Starting AURA Node.js Backend on internal port {BACKEND_PORT}...")
    node_exe = shutil.which("node") or os.path.join(NODE_DIR, "bin", "node")
    server_script = os.path.join(ROOT_DIR, "backend", "server.js")

    def spawn_node():
        return subprocess.Popen([node_exe, server_script], cwd=ROOT_DIR, env=node_env)

    node_proc = spawn_node()

    def supervise_node():
        nonlocal node_proc
        while True:
            time.sleep(2)
            if node_proc.poll() is not None:
                print(f"[Supervisor] Node backend exited with code {node_proc.returncode}; restarting...")
                node_proc = spawn_node()

    threading.Thread(target=supervise_node, daemon=True).start()

    # Wait for Express to bind port 5000
    for _ in range(90):
        try:
            with urllib.request.urlopen(f"{BACKEND_HTTP}/api/health", timeout=1) as r:
                if r.status == 200:
                    print("AURA Node.js Backend is ready!")
                    break
        except Exception:
            time.sleep(0.5)


@spaces.GPU
def aura_gpu_hook(prompt: str = ""):
    return f"AURA active: {prompt}"


with gr.Blocks(title="AURA Coding Platform") as demo:
    gr.Markdown("# AURA Coding Platform")
    gr.Button("Status").click(fn=aura_gpu_hook, outputs=gr.Textbox())


def attach_proxy_routes(fastapi_app):
    """Forward all HTTP and WebSocket traffic on port 7860 to AURA Node.js on port 5000."""
    http_client = httpx.AsyncClient(base_url=BACKEND_HTTP, timeout=120.0, follow_redirects=False)

    @fastapi_app.middleware("http")
    async def proxy_to_aura(request, call_next):
        if request.url.path.startswith("/hf-gradio"):
            return await call_next(request)

        url = request.url.path
        if request.url.query:
            url = f"{url}?{request.url.query}"

        headers = {
            k: v
            for k, v in request.headers.items()
            if k.lower() not in {"host", "content-length", "connection"}
        }
        # Preserve original external host/proto so Google OAuth callback URL matches *.hf.space
        if "x-forwarded-host" not in headers and request.headers.get("host"):
            headers["x-forwarded-host"] = request.headers["host"]
        if "x-forwarded-proto" not in headers:
            headers["x-forwarded-proto"] = request.url.scheme or "https"

        body = await request.body()
        upstream = None
        for attempt in range(3):
            try:
                upstream = await http_client.request(
                    method=request.method,
                    url=url,
                    headers=headers,
                    content=body,
                )
                break
            except httpx.ConnectError:
                if attempt == 2:
                    return Response(
                        content='{"success":false,"error":"Backend warming up, please retry in 2s."}',
                        status_code=503,
                        media_type="application/json",
                    )
                await asyncio.sleep(0.5)

        resp_headers = {
            k: v
            for k, v in upstream.headers.items()
            if k.lower() not in {"content-encoding", "transfer-encoding", "connection", "content-length"}
        }
        return Response(
            content=upstream.content,
            status_code=upstream.status_code,
            headers=resp_headers,
        )

    async def proxy_ws(websocket: WebSocket):
        await websocket.accept()
        qs = f"?{websocket.url.query}" if websocket.url.query else ""
        target = f"{BACKEND_WS}{websocket.url.path}{qs}"
        try:
            async with websockets.connect(target, max_size=None) as upstream_ws:
                async def client_to_upstream():
                    try:
                        while True:
                            msg = await websocket.receive()
                            if msg.get("text") is not None:
                                await upstream_ws.send(msg["text"])
                            elif msg.get("bytes") is not None:
                                await upstream_ws.send(msg["bytes"])
                    except WebSocketDisconnect:
                        pass

                async def upstream_to_client():
                    try:
                        async for data in upstream_ws:
                            if isinstance(data, bytes):
                                await websocket.send_bytes(data)
                            else:
                                await websocket.send_text(data)
                    except Exception:
                        pass

                await asyncio.gather(client_to_upstream(), upstream_to_client())
        except Exception:
            try:
                await websocket.close()
            except Exception:
                pass

    for ws_path in ["/socket.io/{rest:path}", "/yjs/{rest:path}", "/yjs", "/aura-live/{rest:path}", "/aura-live"]:
        fastapi_app.add_api_websocket_route(ws_path, proxy_ws)


if __name__ == "__main__":
    start_aura_node_backend()

    _orig_create_app = gr_routes.App.create_app

    def _patched_create_app(*args, **kwargs):
        fastapi_app = _orig_create_app(*args, **kwargs)
        attach_proxy_routes(fastapi_app)
        return fastapi_app

    gr_routes.App.create_app = _patched_create_app

    print(f"AURA Gradio+ZeroGPU Proxy starting on port 7860 -> {BACKEND_HTTP}")
    demo.launch(
        server_name="0.0.0.0",
        server_port=7860,
        ssr_mode=False,
    )
