FROM python:3.11-slim

# Install FFmpeg and system dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy and install Python dependencies first (layer cache)
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy application source
COPY worker/ ./worker/
COPY pyproject.toml .

# Storage volume mount point
RUN mkdir -p /app/storage /tmp/shorts-capture

# Run the worker
CMD ["python", "-m", "worker.main"]
