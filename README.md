<img src="assets/icon.svg" width="64" height="64" alt="">

# sec-a-wraped

Created in [T3 Code](https://t3.codes).

## Pipeline

Private chat data lives in `data/` (gitignored). See `data/README.md` for the data guide.

1. **Extract**: open the group in Chrome (browse MCP), then run `extractor/driver.js` batches in that tab until `done:true`. The driver resumes from `progress.json`. `extractor/inject.js` hooks Messenger's LightSpeed websocket and calls the app's own fetch-messages task (label 228).
2. **Decode**: `uv run extractor/decode.py data/raw` loads Postgres (`podman start secawrapped-pg`, port 5544) and writes `data/export/`.
3. **Photos**: `uv run extractor/download_media.py .`
4. **Analysis inputs**: `uv run analysis/prep.py` builds `timeline.jsonl` and the 8 labelling chunks.
5. **Labels**: Claude Haiku labels each chunk into `data/analysis/labels/` and runs a focused larp pass into `data/analysis/focus/`. Validate with `analysis/check_labels.py NN` and `analysis/check_focus.py NN`.
6. **Boards**: `uv run analysis/stats.py && python3 analysis/label_boards.py`
7. **Review page**: `python3 analysis/build_review.py`, then open `data/review/index.html`.
