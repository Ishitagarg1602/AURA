import os
import shutil
import subprocess
import sys
import tarfile
import urllib.request

try:
    import spaces

    @spaces.GPU
    def gpu_warmup():
        return "ready"
    print("ZeroGPU @spaces.GPU hook registered.")
except Exception as e:
    print(f"Note: spaces.GPU hook not active ({e})")
    def gpu_warmup():
        return "ready"


ROOT_DIR = os.path.dirname(os.path.abspath(__file__))
NODE_DIR = "/tmp/node-v20.19.0-linux-x64"
NODE_TAR = "/tmp/node20.tar.xz"
NODE_URL = "https://nodejs.org/dist/v20.19.0/node-v20.19.0-linux-x64.tar.xz"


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


def main():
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

    os.environ.setdefault("PORT", "7860")
    os.environ["NODE_ENV"] = "production"

    print(f"Starting AURA Full-Stack Server on port {os.environ['PORT']}...")
    node_exe = shutil.which("node") or os.path.join(NODE_DIR, "bin", "node")
    proc = subprocess.Popen(
        [node_exe, os.path.join(ROOT_DIR, "backend", "server.js")],
        cwd=ROOT_DIR,
        env=os.environ,
    )
    sys.exit(proc.wait())


if __name__ == "__main__":
    main()
