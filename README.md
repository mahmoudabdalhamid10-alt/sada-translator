# Sada (صدى)

Speak Egyptian Arabic, hear English. Runs in Chrome: speech recognition in the browser, translation on the server, spoken output through the browser voice.

`GEMINI_API_KEY` (translation) and optional `GROQ_API_KEY` (Whisper) are set as environment variables. No keys are stored in this repo.

**Keep-alive removed deliberately on 19 Dec 2026.** The GitHub Action that pinged this backend every 10 minutes was deleted to stay inside the Render free instance-hour cap; the service now sleeps when idle, so the first request can take about a minute. Do not add a keep-alive back.
