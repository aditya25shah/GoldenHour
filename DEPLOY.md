# Deploy GoldenHour

This app is now prepared for a single-service deploy.

## Render

1. Push this project to GitHub.
2. In Render, create a new `Blueprint` deployment from the repo.
3. Render will pick up [`render.yaml`](/C:/Users/ADITYA%20SHAH/OneDrive/Desktop/GoldenHour/app/render.yaml) and build the Docker image from [`Dockerfile`](/C:/Users/ADITYA%20SHAH/OneDrive/Desktop/GoldenHour/app/Dockerfile).
4. Add environment variables in Render:
   - `APP_SETTINGS_PATH=data/settings.json`
   - `CORS_ALLOW_ORIGINS=*`
   - `TELEMETRY_INTERVAL_SECONDS=1.5`
   - `ETA_REFRESH_SECONDS=20`
   - `ARRIVAL_COUNTDOWN_SECONDS=60`
   - Optional Twilio variables only if you want real calls
5. Deploy. Health check is `GET /health`.

## Docker

From the [`app`](/C:/Users/ADITYA%20SHAH/OneDrive/Desktop/GoldenHour/app) directory:

```bash
docker build -t goldenhour .
docker run -p 8000:8000 --env-file .env goldenhour
```

## Important limitation

Emergency requests are stored in memory in the current app. On restart or redeploy, active requests disappear. This deploy setup is fine for MVP/demo use, not for durable production state.
