---
title: Local LLM - choosing a model
tags:
  - vtt
  - local-llm
  - model-server
  - hardware
  - guide
status: draft
---

# Local LLM - choosing a model

> [!abstract] In short
> No model is prescribed. Each person picks one that fits their own computer. Find out what the computer has, compare that with the model, then try it and measure.

This note is self-contained. It covers the optional local model server used with Diabolic VTT, run either as the Docker Compose service named `ollama` (behind the profile `local-ai`) or installed as a normal application on the computer. The VTT finds the server through one setting, `OLLAMA_URL`. Setting it up and using it in the game is covered in the [local AI walkthrough](../../docs/local-ai-walkthrough.md); this note is about choosing a model that fits your computer.

Three steps:

1. Find out what your computer has.
2. Compare that with the model.
3. Try it and measure.

Three numbers matter most:

- **Video memory** (also called VRAM): the memory on the graphics card. This decides how big a model can run fast.
- **RAM**: the computer's main memory. A model that does not fit in video memory runs here, much more slowly.
- **Free disk space**: each model is a download of about 1 GB to 20 GB or more.

## Find out what your computer has

Write down the three numbers as you go.

### Linux

RAM. Read the `total` figure on the `Mem:` line.

```
free -h
```

Free disk space. Read the `Avail` column for the disk that holds your Docker data or your home folder.

```
df -h
```

Graphics card. This lists the cards in the computer.

```
lspci | grep -iE "vga|3d|display"
```

NVIDIA card: the table shows memory as `used / total` in MiB for each card. The total is your video memory. The second command prints only the name and the total.

```
nvidia-smi
nvidia-smi --query-gpu=name,memory.total --format=csv
```

If `nvidia-smi` is not found, the NVIDIA driver is not installed.

AMD card: this prints the video memory in bytes. Divide by 1073741824 to get GB.

```
cat /sys/class/drm/card*/device/mem_info_vram_total
```

Intel graphics built into the processor have no memory of their own. They share the computer's RAM. Plan as if you had no graphics card.

> [!note] Other cards and Docker
> The project's Compose service gives the container no graphics card, so it runs on the processor. To use a card, install the local model server as a normal application, or give the container the card yourself (NVIDIA only, see below). A native install of the server may also be able to use an AMD card; see the server's hardware support page (`https://docs.ollama.com/gpu`).

### macOS

Chip and memory. Read the `Chip` and `Memory` lines.

```
system_profiler SPHardwareDataType
```

Memory in bytes, if you want the exact number. Divide by 1073741824 to get GB.

```
sysctl hw.memsize
```

Free disk space. Read the `Avail` column.

```
df -h /
```

On Apple Silicon (M-series chips) there is no separate video memory. The processor and the graphics part share one pool, called unified memory. The `Memory` figure is the number to plan with, but the system and your other programs use part of it.

On an older Intel Mac, this shows the graphics card and its `VRAM`:

```
system_profiler SPDisplaysDataType
```

> [!warning] Docker on a Mac
> Docker Desktop on a Mac cannot pass the graphics part of the chip to a container. The Compose service runs on the processor there. For speed on a Mac, install the local model server as a normal application and set `OLLAMA_URL=http://host.docker.internal:11434`.

### Windows

Open PowerShell.

RAM, in GB:

```
[math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory / 1GB, 1)
```

Free disk space, in GB, for each drive:

```
Get-CimInstance Win32_LogicalDisk -Filter "DriveType=3" | Select-Object DeviceID, @{n="FreeGB";e={[math]::Round($_.FreeSpace/1GB,1)}}, @{n="SizeGB";e={[math]::Round($_.Size/1GB,1)}}
```

Name of the graphics card:

```
Get-CimInstance Win32_VideoController | Select-Object Name
```

> [!warning] Do not trust `AdapterRAM`
> The `AdapterRAM` figure from that same command cannot show more than 4 GB, so it is wrong for most modern cards.

Video memory, the reliable way: open Task Manager (Ctrl+Shift+Esc), choose **Performance**, then **GPU**. Read **Dedicated GPU memory**. It shows `used / total`. The total is your video memory. Ignore "Shared GPU memory": that is ordinary RAM and it is slow.

NVIDIA card: this also works, and gives the same total in MiB.

```
nvidia-smi
```

### If you use Docker

Docker may be allowed less memory than the computer has. This matters when the model runs on the processor.

```
docker info
```

Read the `Total Memory` line. That is the most a container can use.

- Docker Desktop on macOS, or on Windows with Hyper-V: change it in Settings, under Resources. The default is half of the computer's memory.
- Docker Desktop on Windows with WSL 2: the limit belongs to WSL. The default is half of the computer's memory. Change it in the WSL Settings app, or with `memory=` in the `.wslconfig` file.
- Docker Engine on Linux: containers can use all of the computer's memory unless you set a limit.

To check that a container can see an NVIDIA card, Docker's own test is:

```
docker run -it --rm --gpus all ubuntu nvidia-smi
```

It downloads a small image the first time. If it prints the same table as `nvidia-smi` on the computer itself, containers can use the card. If it prints an error, fix Docker's NVIDIA support before giving a container the card. It needs a working NVIDIA driver, plus Docker Desktop with the WSL 2 backend on Windows or the [NVIDIA Container Toolkit](https://docs.nvidia.com/datacenter/cloud-native/container-toolkit/latest/install-guide.html) on Linux.

## Compare that with the model

Models are listed in the server's model library (`https://ollama.com/library`). Each model has its own page, and a "Tags" list with every variant. Here is what to read.

- **Download size**, for example `3.4GB`. This is the most useful number. It is the disk space needed, and close to the memory needed.
- **Parameter count**, for example `4b` or `8b`. "b" means billion. More parameters usually means better answers, a larger file and slower replies.
- **Quantization**, for example `Q4_K_M`. This is how much the model was compressed. `Q4` is about 4 bits per parameter. It is the usual default and a good balance. `Q8` and `fp16` variants are larger and need much more memory for a small gain.
- **Context length**, for example `128K`. This is the most text the model can keep in mind at once. It is a maximum, not what is used. The server picks a default context length; set `OLLAMA_CONTEXT_LENGTH` on the `ollama` service to choose one.
- **Capability badges.** `tools` means the model can call functions offered by a program. `vision` means it can read images. `thinking` means it reasons before it answers, which makes the first reply slower. An `embedding` model is for search, not chat. `cloud` means the model can run on someone else's servers; this project's service has cloud models switched off.
- **Licence.** Each model has its own terms. Read them, above all if you share or sell what you make.

A tag is the full name you pull, such as `name:4b`. The part after the colon picks the variant.

After a model is downloaded, this prints the same facts for the copy you have:

```
docker compose --profile local-ai exec ollama ollama show <model-tag>
```

### A rule of thumb

> [!tip] Rule of thumb, not a guarantee
> **The model's file size, plus about 1 to 2 GB of headroom for the context, should fit in your video memory.**

- On Apple Silicon, compare with unified memory instead, and leave several GB for the system.
- With no graphics card, compare with RAM (or with Docker's `Total Memory`). It will work, but it is much slower.
- A bigger context needs more memory. If you raise `OLLAMA_CONTEXT_LENGTH`, leave more headroom.
- Other programs use video memory too: a game, a browser, a second screen. Check how much is in use before you start.

### Size classes by video memory

The table gives a model size class for each amount of video memory. It does not prescribe a product. "At 4-bit" means a `Q4` variant.

| Video memory | Model size class | File size to look for | Example tags (checked December 2026) |
| --- | --- | --- | --- |
| None (processor only) | Up to about 4B parameters at 4-bit. Stay near 1B to 2B with 8 GB of RAM. Expect slow replies. | Up to about 3 GB | `gemma3:1b`, `qwen3:1.7b` |
| About 4 GB | Up to about 4B parameters at 4-bit | Up to about 2.5 GB | `qwen3:4b` |
| About 8 GB | Up to about 8B parameters at 4-bit | Up to about 6 GB | `gemma3:4b`, `qwen3:8b` |
| About 12 GB | Up to about 14B parameters at 4-bit | Up to about 10 GB | `gemma3:12b`, `qwen3:14b` |
| 16 GB and up | Up to about 20B parameters at 4-bit, or a 14B model with a bigger context | Up to about 14 GB | `qwen3:14b` |
| 24 GB and up | Up to about 32B parameters at 4-bit | Up to about 22 GB | `gemma3:27b`, `qwen3:30b` |

> [!important] Tags change
> The tags are examples only, not recommendations. Models are added, renamed and removed. Check the library page for the current tags and sizes before you pull anything.

When two models fit, the smaller one answers faster. Start small and move up only if the answers are not good enough.

## Try it and measure

The numbers above are estimates. The only real test is to run the model on your computer.

### With the Compose service

Start the service first: `docker compose --profile halloween --profile local-ai up -d --build` from the project folder, with `OLLAMA_URL=http://ollama:11434` in the `.env` file. Pulling a model is the one step that needs the internet. Then pull a model and run one prompt. `<model-tag>` is a placeholder for the tag you chose.

```
docker compose --profile local-ai exec ollama ollama pull <model-tag>
docker compose --profile local-ai exec ollama ollama run <model-tag> --verbose "Describe a haunted library in three sentences."
docker compose --profile local-ai exec ollama ollama ps
```

### With the server installed on the computer

```
ollama pull <model-tag>
ollama run <model-tag> --verbose "Describe a haunted library in three sentences."
ollama ps
```

Run `ollama ps` soon after the prompt. The model is unloaded after a few idle minutes, and then the list is empty.

### What to look at

**1. Did it fit?** Read the `PROCESSOR` column of `ollama ps`.

- `100% GPU`: the whole model is on the graphics card. This is what you want.
- A split such as `48%/52% CPU/GPU`: the model did not fit. Part of it is in RAM, and replies are much slower.
- `100% CPU`: the graphics card is not used at all. That is normal if you have none, and with the project's Compose service, which gives the container no card.

The `SIZE` column shows the memory the loaded model really takes. The `CONTEXT` column shows the context length in use.

**2. How fast is it?** `--verbose` prints timings after the reply. Read the `eval rate` line. It is the writing speed in tokens per second. A token is about three quarters of a word.

**3. How long until the first reply?** Run the same prompt twice. The first run includes loading the model from disk (`load duration`), which can take many seconds. The second run shows the wait you get while the model stays loaded. Count the seconds between pressing Enter and the first word. With a `thinking` model, the thinking counts as waiting.

### What counts as comfortable

> [!info] A guide, not a standard
> Take these figures as a guide. Tables and tastes differ.

| Eval rate | How it feels at the table |
| --- | --- |
| Under 5 tokens per second | Too slow for live play. Fine for preparing before the session. |
| 5 to 10 tokens per second | Usable if you are patient. Slower than reading aloud. |
| 10 to 20 tokens per second | Comfortable. About as fast as people read. |
| Over 20 tokens per second | Quick. |

For the first reply, 1 to 3 seconds with the model already loaded feels natural. More than about 10 seconds breaks the pace of a game.

### If it does not fit, or it is too slow

Try these in order.

1. **A smaller model.** Pick a lower parameter count, or the same model in a smaller file. Remove the one you do not want, to get the disk space back:

   ```
   docker compose --profile local-ai exec ollama ollama rm <model-tag>
   ```

2. **A smaller context.** Set a lower context length, for example `OLLAMA_CONTEXT_LENGTH: "2048"` under `environment:` of the `ollama` service (in `docker-compose.yml`, or in a `docker-compose.override.yml` of your own), and start the service again. The model then remembers less of the conversation.

   ```
   docker compose --profile halloween --profile local-ai up -d
   ```

3. **A bigger computer on your network.** Run the local model server on a machine with more video memory and point `OLLAMA_URL` at it: `OLLAMA_URL=http://<its IP>:11434`. That server must listen on the network (`OLLAMA_HOST=0.0.0.0`). Its API has no password, so do this on a trusted network only.

## Check what the model says

> [!caution] Always check the output
> A model's output must be checked. Small models make mistakes.

Models state wrong things with confidence. Small models make more mistakes than large ones: they forget details, mix up rules and invent facts. Read every answer before it reaches the table. Check rules against the rulebook. The game master decides, not the model.

## Test results

Tested 9 December 2026 on a laptop (6-core laptop processor, 16 GB RAM, an NVIDIA graphics card with 8 GB video memory), the local model server 0.40.21 in Docker with the GPU switched on, context 4096, thinking off. Prompt: "Describe a haunted library in three sentences."

| Model | Download | Fit (`ollama ps`) | Video memory in use | Speed | First load | Reply when loaded |
| --- | --- | --- | --- | --- | --- | --- |
| `qwen3:0.6b` | 522 MB | 100% GPU | about 1.0 GB of 8 GB | about 200 tokens/s | 3.0 s | 0.3 s |
| `qwen3.5:4b` | 3.3 GB | 100% GPU | about 3.7 GB of 8 GB | about 67 tokens/s | 4.1 s | 1.5 s |

> [!success] Verdict
> An 8 GB card handles a 4B-class model easily, fully on the graphics card, with more than half the video memory left over. A 4B model is a good first choice on such a card.

Notes:
- The container saw the graphics card at the first try (`--gpus=all`).
- The server image itself is 8.6 GB on disk; the two models add about 3.8 GB.
- Not tested yet: an 8B or 9B model, a context larger than 4096, JSON output and image input.
