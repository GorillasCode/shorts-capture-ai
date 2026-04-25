# Shorts Capture AI

Automatically converts long-form video content into short-form clips ready for TikTok, Instagram Reels, and YouTube Shorts.

Upload a video → get back scored, subtitled clips → approve or reject in the review UI.

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│  Browser (React + Vite)                                         │
│  Upload → Live progress → Clip review (approve / reject)        │
└──────────────────────────┬──────────────────────────────────────┘
                           │ HTTP  (port 3001)
┌──────────────────────────▼──────────────────────────────────────┐
│  API  (Fastify / Node.js / TypeScript)                          │
│  Multipart upload → MongoDB → BullMQ job enqueue               │
│  REST: /videos  /clips  /jobs  /auth  /storage                  │
└──────┬───────────────────────────┬───────────────────────────────┘
       │ MongoDB                   │ Redis (BullMQ)
       │                           │
┌──────▼───────────────────────────▼───────────────────────────────┐
│  Worker  (Python / faster-whisper / FFmpeg)                      │
│                                                                   │
│  10-stage pipeline (per job):                                     │
│  load_input → audio_extraction → transcription → segmentation    │
│  → scoring → candidate_selection → clip_rendering               │
│  → subtitle_generation → output_persistence → finalizing        │
└──────────────────────────────────────────────────────────────────┘
       │
┌──────▼──────────────┐
│  MongoDB  (port 27017) — videos, jobs, transcript_segments, clips
│  Redis    (port 6379)  — BullMQ queue + job state
│  Storage  (Docker volume / S3) — original videos + rendered clips
└─────────────────────┘
```

### Monorepo layout

```
shorts-capture-ai/
├── apps/
│   ├── api/              Fastify REST API (Node.js, TypeScript)
│   ├── web/              React + Vite frontend (TypeScript)
│   └── worker-media/     Python pipeline worker
├── packages/
│   ├── shared/           DTOs, enums, API types (consumed by api + web)
│   ├── config/           Zod env-parsing utility
│   ├── tsconfig/         Base TypeScript configs
│   └── eslint-config/    Shared ESLint rules
├── docker-compose.yml        Full stack (production-like)
├── docker-compose.dev.yml    Infrastructure only (MongoDB + Redis)
└── .env.example
```

---

## Prerequisites

| Tool | Version | Purpose |
|------|---------|---------|
| Node.js | 20+ | API + web build |
| pnpm | 9+ | Monorepo package manager |
| Python | 3.11+ | Worker |
| FFmpeg | 6+ | Audio extraction + clip rendering |
| Docker + Docker Compose | v2+ | Infrastructure (MongoDB, Redis) |

Install pnpm if you don't have it:

```bash
npm install -g pnpm
```

---

## Local development (recommended)

Run MongoDB and Redis in Docker; run everything else natively for fast iteration.

### 1. Clone and install

```bash
git clone <repo-url> shorts-capture-ai
cd shorts-capture-ai

# Install Node.js dependencies for all packages/apps
pnpm install

# Set up environment
cp .env.example .env
# .env works as-is for local dev — no changes required
```

### 2. Start infrastructure

```bash
docker compose -f docker-compose.dev.yml up -d
```

Wait for both containers to be healthy:

```bash
docker compose -f docker-compose.dev.yml ps
# mongodb and redis should show "(healthy)"
```

### 3. Start the API

```bash
pnpm --filter api dev
# Listens on http://localhost:3001
# Auto-restarts on TypeScript source changes
```

### 4. Set up the Python worker

```bash
cd apps/worker-media

# Create a virtual environment
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate

# Install dependencies (includes faster-whisper, bullmq, motor)
pip install -r requirements.txt

# Run the worker
python -m worker.main
```

The worker downloads the Whisper model on first run (`base` by default, ~145 MB). Subsequent starts are instant.

### 5. Start the web app

```bash
pnpm --filter web dev
# Opens http://localhost:5173
```

### 6. Log in

The dev auth system accepts a single hardcoded token (no password required):

1. Open http://localhost:5173
2. Enter the token from your `.env`: `DEV_AUTH_TOKEN=dev-secret-token-change-me`
3. Click **Sign in**

---

## Full Docker stack

Run everything (API + worker + web + infrastructure) in containers:

```bash
docker compose up --build
```

| Service | URL |
|---------|-----|
| Web UI | http://localhost:5173 |
| API | http://localhost:3001 |
| MongoDB | mongodb://localhost:27017 |
| Redis | redis://localhost:6379 |

> **First build is slow** — the worker image downloads FFmpeg and Python packages;
> the Whisper model is downloaded on first job run.

---

## Environment variables

Copy `.env.example` to `.env`. The defaults work for local dev without changes.

| Variable | Default | Description |
|----------|---------|-------------|
| `API_PORT` | `3001` | Fastify listen port |
| `API_HOST` | `0.0.0.0` | Fastify bind address |
| `MONGO_URI` | `mongodb://localhost:27017/shorts_capture` | MongoDB connection |
| `REDIS_HOST` | `localhost` | Redis host |
| `REDIS_PORT` | `6379` | Redis port |
| `STORAGE_DRIVER` | `local` | `local` or `s3` |
| `STORAGE_LOCAL_BASE_PATH` | `./storage` | Local storage root |
| `API_PUBLIC_URL` | `http://localhost:3001` | Browser-accessible base URL for file links |
| `DEV_AUTH_TOKEN` | `dev-secret-token-change-me` | Bearer token for dev auth |
| `VITE_API_BASE_URL` | `http://localhost:3001` | API base URL used by the browser |
| `WHISPER_MODEL` | `base` | Whisper model size (`tiny`, `base`, `small`, `medium`, `large-v3`) |
| `WHISPER_DEVICE` | `cpu` | `cpu` or `cuda` |
| `WORKER_MAX_CLIPS_PER_VIDEO` | `5` | Maximum clips extracted per video |
| `WORKER_MIN_CLIP_DURATION_SEC` | `20` | Minimum clip length in seconds |
| `WORKER_MAX_CLIP_DURATION_SEC` | `90` | Maximum clip length in seconds |

---

## How it works

### Upload flow

1. User selects a video in the browser (up to 4 GB, MP4/MOV/AVI/MKV/WebM)
2. Browser streams the file to `POST /videos/upload` via XHR (real upload progress)
3. API saves the file to the storage volume and creates a `Video` + `Job` document in MongoDB
4. API enqueues a `media-processing` job in Redis via BullMQ
5. Browser polls `GET /jobs/:jobId` every 3 seconds and displays a live progress timeline

### Processing pipeline (worker)

The worker listens on the BullMQ queue. Each job runs through 10 sequential stages:

| Stage | What happens |
|-------|-------------|
| `load_input` | Downloads/resolves the original file to a local work directory |
| `audio_extraction` | FFmpeg extracts 16 kHz mono WAV for Whisper |
| `transcription` | faster-whisper transcribes with VAD filtering |
| `segmentation` | Segments filtered by confidence, merged on silence gaps |
| `scoring` | Sliding-window scoring across 9 signals (see below) |
| `candidate_selection` | Non-maximum suppression picks top N non-overlapping clips |
| `clip_rendering` | FFmpeg cuts each clip from the original video |
| `subtitle_generation` | SRT subtitle file generated per clip |
| `output_persistence` | Clips + SRTs uploaded to storage, Clip docs created in MongoDB |
| `finalizing` | Video and Job status set to `completed` |

MongoDB is updated at each stage transition so the frontend can show granular progress.

### Clip scoring signals

Each candidate window is scored against 9 independent signals, then combined with calibrated weights:

| Signal | Weight | What it measures |
|--------|--------|-----------------|
| `hook_strength` | 0.22 | Opening phrases that drive retention ("the truth is…", "here's why…") |
| `duration` | 0.20 | Platform fit — ideal range 30–60 s, hard cutoffs at 20 s / 90 s |
| `self_containment` | 0.16 | Clip makes sense without surrounding context |
| `information_density` | 0.12 | Words per second — penalizes rambling and rushing |
| `emotional_phrasing` | 0.10 | Adjectives, opinions, direct advice |
| `tutorial_signals` | 0.10 | How-to structure, step patterns, insight phrases |
| `qa_structure` | 0.05 | Question followed by answer within the clip |
| `silence_ratio` | 0.03 | Ratio of speech to dead air |
| `transcription_confidence` | 0.02 | Whisper avg_logprob as speech clarity proxy |

### Storage

In local mode, files are written to the `storage/` Docker volume and served by the API at `/storage/*`. The URL format `http://localhost:3001/storage/<key>` is stored in MongoDB so the browser can stream videos directly.

The `StorageService` (API) and `StorageClient` (worker) share the same volume at `/app/storage` — no copying between containers.

To switch to S3, set `STORAGE_DRIVER=s3` and add the S3 env vars (stub ready in `local.storage.ts`).

### Queue processing

BullMQ handles job lifecycle:
- **Retry:** failed jobs retry up to 3 times with exponential backoff (10 s, 30 s, 90 s)
- **Manual retry:** `POST /jobs/:jobId/retry` resets the job and re-enqueues
- **Concurrency:** the worker processes one job at a time by default (CPU-bound FFmpeg + Whisper)

---

## API reference

All endpoints require `Authorization: Bearer <token>`.

### Videos

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/videos/upload` | Upload a video (multipart/form-data) |
| `GET` | `/videos` | List your videos |
| `GET` | `/videos/:videoId` | Get a video with its clips |

### Clips

| Method | Path | Description |
|--------|------|-------------|
| `PATCH` | `/clips/:clipId/status` | Approve or reject a clip |

### Jobs

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/jobs/:jobId` | Get job status and current stage |
| `POST` | `/jobs/:jobId/retry` | Retry a failed job |

### Health

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/health` | Returns `{ status, uptime }` |

### Auth (dev)

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/auth/dev-login` | Exchange `DEV_AUTH_TOKEN` for a session |
| `GET` | `/auth/me` | Validate current token |

---

## Running tests

### Python worker (unit tests)

```bash
cd apps/worker-media
source .venv/bin/activate
pytest tests/ -v
```

The scorer tests are fully deterministic — no Whisper, no FFmpeg, no network.

### Node.js packages

```bash
pnpm test
```

---

## Known limitations

- **Single worker process:** Jobs are processed sequentially. Scale by running multiple worker containers (BullMQ handles concurrency safely).
- **CPU-only Whisper:** Set `WHISPER_DEVICE=cuda` and use a CUDA-enabled base image for GPU acceleration.
- **Dev auth only:** The `DEV_AUTH_TOKEN` flow is intentionally minimal. Replace `apps/api/src/plugins/auth.plugin.ts` with JWT/OAuth for production.
- **Local storage only:** S3 driver interface exists but the implementation is stubbed. Fill in `apps/api/src/infrastructure/storage/s3.storage.ts` for production storage.
- **No CDN:** Clip video files are served directly by the API process. For production, put a CDN in front of S3.
- **No email / notifications:** Users must check the UI to see when processing completes.

---

## Future improvements

- [ ] GPU acceleration (CUDA Whisper + hardware-accelerated FFmpeg)
- [ ] S3 / Cloudflare R2 storage driver
- [ ] JWT + Google OAuth
- [ ] Webhook notifications on job completion
- [ ] Vertical (9:16) cropping with face-detection or saliency map
- [ ] Burn-in subtitle rendering as an alternative to SRT
- [ ] LLM-based clip re-ranking (the scoring engine is already swappable)
- [ ] Background music + volume normalization
- [ ] Bulk export to social platform APIs
