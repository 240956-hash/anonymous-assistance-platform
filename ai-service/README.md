# ai-service

AI lawyer on FastAPI: retrieval over Kazakhstan laws stored in pgvector and an
answer from the LLM with article references. Deployed on Render.

Owner: Omar Aktoty. Law texts are collected in AAP-57, the service is built in
AAP-45 and AAP-46.

Environment: copy `.env.example` to `.env`. These keys stay on the server and
in GitHub Secrets only. Question texts must not be written to logs.
