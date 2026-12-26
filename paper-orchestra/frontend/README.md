# PaperOrchestra Streamlit demo

The browser demo from the original project. For everyday work, use the [desktop app](../../paper-orchestra-desktop/README.md) instead: it adds projects, version history, resuming and reports.

## Run

Set up the [backend](../README.md#install) first, then from `paper-orchestra/`:

```bash
.venv/bin/python -m streamlit run frontend/app.py
```

Open the address shown in the terminal, usually `http://localhost:8501`.

The demo runs on Linux and Windows. On macOS the page opens, but starting a paper fails, because the demo uses a Linux-only call to start the pipeline.

## Stop a run

The demo starts `paper_writing_cli.py` in the background. On Linux it ends together with the Streamlit server, so `Ctrl+C` is enough. If a run is left over, on Windows for example, end the Python process that runs `paper_writing_cli.py`. On Linux:

```bash
pgrep -fl paper_writing_cli.py    # find it
kill <PID>
```
