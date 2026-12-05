# Oracle Always Free demo deployment

This setup runs the FastAPI biometric service on an Oracle Cloud Ampere A1 VM and exposes it through a temporary Cloudflare Quick Tunnel. It is intended for an investor demo, not production uptime. The Quick Tunnel hostname changes if the tunnel restarts.

## 1. Create the VM

In Oracle Cloud, create an Always Free eligible Ampere A1 VM with Ubuntu ARM64 in your home region. Allocate up to 2 OCPUs and 12 GB of memory. Create an SSH key pair and retain the private key securely.

Keep the VM's public ingress closed except for SSH (port 22). The API binds to the VM's loopback interface; Cloudflare Tunnel makes the outbound connection, so do not open port 8000 publicly.

Oracle may have limited A1 capacity in some regions and may reclaim very low-usage free instances. Keep this limitation in mind for a scheduled presentation.

## 2. Install Docker and get the project

Connect to the VM over SSH, install Docker Engine and the Compose plugin using Docker's Ubuntu instructions, then clone this repository onto the VM. Change into the repository's `backend` directory.

## 3. Configure the shared service key

Copy `.env.example` to `.env` on the VM and replace `BIOMETRIC_SERVICE_API_KEY` with a long random secret. Keep `INFERENCE_WORKERS=1` for the 2-OCPU demo VM. Do not commit `.env` or put this value in a `NEXT_PUBLIC_` variable.

Use that exact same service key for `BIOMETRIC_SERVICE_API_KEY` in the Vercel project's Production environment variables.

## 4. Start the API

From `backend`, run:

```sh
docker compose up -d --build
docker compose logs -f biometric-api
```

The first start downloads the SpeechBrain, Whisper, and InsightFace model files. Wait for the log line `All models loaded — server ready.` The model files are stored in Docker volumes so ordinary container restarts do not download them again.

Check readiness on the VM:

```sh
curl http://127.0.0.1:8000/health
```

The response should report `"status":"ok"`.

## 5. Expose it over HTTPS for the demo

Install `cloudflared` on the VM using Cloudflare's official instructions, then run:

```sh
cloudflared tunnel --url http://127.0.0.1:8000
```

Copy the generated `https://....trycloudflare.com` URL. Keep the tunnel process running during the presentation. Quick Tunnels are temporary and have no uptime guarantee.

## 6. Point Vercel at the service

In Vercel's Production environment variables, set:

- `SPEAKER_SERVICE_URL` to the generated HTTPS URL, with no path suffix.
- `BIOMETRIC_SERVICE_API_KEY` to the same secret configured on the VM.

Redeploy the Vercel site after changing its environment variables. The browser calls Vercel's authenticated API routes; Vercel calls the biometric service. Do not add the service secret to a public variable.

## ARM package compatibility

The pinned Python 3.11 packages include Linux ARM64 wheels for PyTorch, torchaudio, ONNX Runtime, CTranslate2, and OpenCV. InsightFace 0.7.3 is source distributed and may need a compiler during installation. The provided container build is the final compatibility check; this workspace did not have a running Docker engine available to perform an ARM64 image build.

InsightFace's pretrained model license is a separate consideration from hosting and should be reviewed before commercial use.
