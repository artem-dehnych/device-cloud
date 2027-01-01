# web

One page: the registered devices, the latest reading of each, and whether the
device is online (a reading in the last 30 seconds), stale, or has no data.

The page is rendered on the server for every request. `API_URL` and `API_KEY`
are read there and never reach the browser.

```bash
docker compose up -d --build                                    # http://localhost:3100
API_KEY=local-dev-key npm run dev -w apps/web -- --port 3100    # against a running api
```

It runs locally only; it is not deployed to GKE.
