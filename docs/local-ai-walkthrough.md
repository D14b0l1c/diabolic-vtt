# Local AI (optional): local model server setup walkthrough

Diabolic VTT can connect to a local model server running on your own computer or home lab, as the optional `ollama` service of `docker-compose.yml`. This increment is a setup and verification walkthrough for the DM: start the service, check the connection, download a model, see the installed models and run a test prompt. Normal gameplay never needs AI, and the game works the same with the feature off.

- Server image: `ollama/ollama` (pinned in `docker-compose.yml`; see [Server version](#server-version))
- Model library, where model names are listed: `https://ollama.com/library`

## What it does and does not do

- **DM only.** The **Local AI (optional)** block sits in the DM's area of the Characters tab. Players' screens never show it, the server refuses its requests from anyone but the connected DM, and nothing about it is broadcast to players.
- **Nothing from the game is sent.** The only text that reaches the model is what the DM types into the step 5 test box. No game state, hidden content, character sheets, chat or secrets are sent. Campaign writing, map and token generation are future work.
- **Never in the way.** Every call to the local model server is asynchronous and time-limited. If the server is absent, slow or failing, the walkthrough shows the problem and the game carries on.
- **Off by default.** Without `OLLAMA_URL` the feature is off and the `ollama` service is not started.

## Before you start: hardware

| | Guidance |
|---|---|
| **CPU only** | Works on any recent x86-64 or ARM computer. Small models (1B to 8B parameters) answer in seconds to a minute; larger ones can take several minutes per answer. The first prompt after starting also loads the model into memory, which is the slowest. |
| **GPU** | Much faster. NVIDIA GPUs need the NVIDIA Container Toolkit on the host and a GPU reservation added to the `ollama` service; AMD GPUs need the `ollama/ollama:rocm` image and device mappings. See the image's documentation page (`https://hub.docker.com/r/ollama/ollama`) for the host-specific steps. Apple Silicon GPUs are not available inside Docker; Docker on a Mac runs the local model server on the CPU. |
| **Memory (RAM or VRAM)** | Roughly the model's download size plus 1 to 2 GB. An 8B model such as `qwen3:8b` (about 5 GB) wants 8 GB free; a 3B model about 4 GB; a 1B model about 2 GB. If memory is short, pick a smaller model. |
| **Disk** | Each model takes its download size on disk (1 to 10 GB for small and medium models) in the `diabolic-ollama-models` volume, plus about 4 GB for the local model server's image. |
| **Internet** | Needed once, to download the image and each model. After that everything runs offline. |

The default model in the walkthrough is `qwen3:8b`. On a small computer try `qwen3:1.7b` or `llama3.2:3b` instead.

## Step by step

### 1. Start the service

On the computer that runs the tabletop, create (or edit) the `.env` file next to `docker-compose.yml` and add:

```
OLLAMA_URL=http://ollama:11434
```

Then start the tabletop together with the local model server:

```sh
docker compose --profile local-ai up -d --build
```

`http://ollama:11434` is the service's address inside the compose network. No host port is published, so the local model server is reachable only by the tabletop container. The walkthrough shows both lines with **Copy** buttons.

Without the `.env` line the tabletop starts with the feature off, even if the `ollama` service is running. Without `--profile local-ai` the `ollama` service is not started.

### 2. Check the connection

Join as DM, open **Local AI (optional)** in the Characters tab and press **Check connection** (it also runs when you open the block). A tick and "Connected to" with the server's version mean the tabletop can reach the service. Steps 1 and 2 tick together, because a running service is only visible once the tabletop can reach it.

### 3. Download a model

Type a model name from the model library (`https://ollama.com/library`; the box starts with `qwen3:8b`) and press **Pull**. The download runs in the local model server's container; the step shows its progress and ticks when the model is installed. You can close the block and come back; the download carries on. Only one download runs at a time.

From a terminal, the same thing is:

```sh
docker compose exec ollama ollama pull qwen3:8b
```

### 4. Installed models

Lists the models the local model server has, with their sizes. **Use** puts a model's name in the box used by steps 3 and 5. The step ticks once at least one model is installed.

### 5. Test a prompt

Type a short prompt and press **Run test**. The answer appears with the time it took. A tick here means the whole chain works: tabletop, network, local model server and the model. The first answer after a model is loaded is the slowest.

## How to verify from a terminal

```sh
docker compose --profile local-ai ps           # both services running
docker compose exec ollama ollama list                             # installed models
docker compose exec diabolic-vtt printenv OLLAMA_URL         # http://ollama:11434
docker compose logs --tail 50 ollama                               # what the local model server is doing
```

## Troubleshooting

| What the step says | What to do |
|---|---|
| **Not configured** | `OLLAMA_URL` is empty for the tabletop. Add the `.env` line from step 1 and run the step 1 command again (the tabletop container must be recreated to see it). |
| **Not a valid address** | `OLLAMA_URL` must start with `http://` or `https://`, for example `http://ollama:11434`. |
| **Cannot reach the server** | The `ollama` container is not running, or the services were started from different compose projects. Check `docker compose ps`; start both with the step 1 command. |
| **Did not answer in time** | The local model server is still starting, loading a model, or busy with a download. Wait a minute and check again. On CPU, large models may exceed the test timeout; try a smaller model. |
| **Model not installed** | The model name is not installed (step 5) or does not exist in the library (step 3). Check the spelling, including the tag after `:`, and download it in step 3. |
| **Already running** | A download or a test prompt is in progress. Wait for it to finish. |
| **Download stops or fails** | Check free disk space and the internet connection, then press **Pull** again; the local model server resumes partial downloads. |

### Timeouts

The tabletop service reads these optional settings (milliseconds):

| Variable | Default | Used for |
|---|---|---|
| `OLLAMA_STATUS_TIMEOUT_MS` | 3000 | Check connection (version and model list) |
| `OLLAMA_GENERATE_TIMEOUT_MS` | 120000 | One test prompt |
| `OLLAMA_PULL_IDLE_TIMEOUT_MS` | 120000 | A download that sends no progress for this long is stopped |

## Server version

The `ollama` service in `docker-compose.yml` is pinned to one tested release, by tag and digest:

```
ollama/ollama:0.40.21@sha256:8079c3b9ed3c128e1eb2f5f59157f5ad895b7050eb8a9fcd4c06f496b282c3fd
```

The digest is the multi-arch image index (linux/amd64 and linux/arm64), so every computer that starts the service gets exactly the same image. Docker uses the digest; the tag is there for people to read.

The image version and the model are separate things. The image is the local model server program; models (for example `qwen3:8b`) are downloaded into the `diabolic-ollama-models` volume and are named by their own model tag. Changing the image does not change or remove any model, and a model keeps its name across image versions.

### Bumping to a newer release

1. Pick the newest release that is not marked pre-release on the server's releases page (`https://github.com/ollama/ollama/releases`). Release candidates (`-rc`) are not used.
2. Read its release notes for changes to `/api/version`, `/api/tags`, `/api/pull` or `/api/generate`, the four endpoints the tabletop calls, and for changes to `OLLAMA_HOST` or `OLLAMA_NO_CLOUD`.
3. Find the tag's index digest (not one platform's digest): `docker buildx imagetools inspect ollama/ollama:<version>` prints it as `Digest:`.
4. Change the `image:` line to `ollama/ollama:<version>@sha256:<digest>` and run `node --test app/tests/*.test.js`.
5. Restart with the step 1 command, then run steps 2 to 5 of the walkthrough (connection, a small model download, installed models, one test prompt).

Docker replaces the container and keeps the `diabolic-ollama-models` volume, so installed models stay.

### Rolling back

Put the previous `image:` line back (it is in the repository history: `git log -p -- docker-compose.yml`) and run the step 1 command again. Models stay in the volume. A model downloaded by a newer server release can, rarely, need that newer version; if a model then fails to load, remove it and download it again.

## Privacy

- The local model server runs on your own computer or LAN. Prompts and answers do not leave it; the service is started with `OLLAMA_NO_CLOUD=1`, so it does not use cloud models.
- The only internet traffic is downloading the image and the models you choose.
- Players never see the walkthrough, the prompts or the answers. The routes answer only the connected DM's screen and nothing is broadcast.
- The DM role works on the honor system (anyone can join as DM) unless the server is started with a `DM_PASSPHRASE`, so anyone who can open the tabletop as DM can use this walkthrough. Run it only on a network you trust.

## Keeping and removing models

Models live in the `diabolic-ollama-models` volume and survive restarts, rebuilds and server image changes. `docker compose down -v` deletes volumes, including the models and the game state; avoid `-v` if you want to keep them. To remove one model:

```sh
docker compose exec ollama ollama rm qwen3:8b
```

To turn the feature off, remove the `OLLAMA_URL` line from `.env` and start without `--profile local-ai`.
