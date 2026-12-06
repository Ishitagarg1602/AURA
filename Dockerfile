FROM node:20-bookworm-slim

# Install C++ (g++), Java (JDK), Python 3, pip, and ffmpeg for compilers, Edge-TTS, and voice noise filtering
RUN apt-get update && apt-get install -y --no-install-recommends \
    g++ \
    default-jdk \
    python3 \
    python3-pip \
    ffmpeg \
    ca-certificates \
  && pip3 install --no-cache-dir --break-system-packages edge-tts \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install Node dependencies and build production frontend
COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

# Hugging Face Spaces standard port
ENV NODE_ENV=production
ENV PORT=7860
EXPOSE 7860

CMD ["node", "backend/server.js"]
