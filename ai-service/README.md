# ai-service

AI lawyer on FastAPI: retrieval over Kazakhstan laws stored in pgvector and an
answer from the LLM with article references. Deployed on Render.

Owner: Omar Aktoty. Law texts are collected in AAP-57, the law base is AAP-45,
the service is AAP-46.

Environment: copy `.env.example` to `.env`. These keys stay on the server and
in GitHub Secrets only. Question texts must not be written to logs.

## Law base (AAP-45)

- Table `law_chunks` in Supabase: one row per article with its vector
  (pgvector, 384 numbers). Only this service reads and writes it.
- Vectors come from `intfloat/multilingual-e5-small`, computed locally with
  fastembed. No external API; the model (about 0.1 GB) is downloaded once from
  Hugging Face.
- Law files and their format: `data/README.md`.

```
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python -m pytest -q tests
python -m scripts.ingest_laws
python -m scripts.search_check
```

`ingest_laws` can be run again at any time: unchanged articles are skipped,
changed ones are updated, and articles that disappeared are removed.
