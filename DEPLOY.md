# Deploying Inkspin for free

The client stays on Vercel. The API runs on **Render's free web service** and
stores its data in a free **Neon** PostgreSQL database. Both are on free plans,
so nothing is paid for, but check their current terms before you rely on them.

| Piece | Host | Free plan notes |
| --- | --- | --- |
| Client (React) | Vercel | Already deployed. |
| API (Express, Docker) | Render, from `server/Dockerfile` | Sleeps after 15 minutes without traffic; the first request after that takes about a minute. 750 free instance hours a month. The disk is erased on every deploy, so the data lives in the database. |
| Database | Neon | About 1 GB of storage per project. Idle databases pause and wake on the next request. |

Render's own free Postgres expires after 30 days, which is why Neon is used here.

## 1. Create the database (Neon)

1. Sign up at [neon.com](https://neon.com) and create a project.
2. Copy the connection string from the dashboard. It looks like
   `postgresql://user:password@ep-xxxx.region.aws.neon.tech/neondb?sslmode=require`.
3. Keep it. You will paste it into Render in step 2. The tables are created
   automatically the first time the API connects.

## 2. Deploy the API (Render)

1. Push this repository to GitHub, including the `render.yaml` at the root.
2. In Render, choose **New > Blueprint**, pick the repository and approve the
   `inkspin-api` service.
3. Fill in the variables Render asks for:
   - `DATABASE_URL`: the Neon connection string from step 1.
   - `CORS_ORIGIN`: leave it blank for now; set it in step 4.
   - The AI keys (`GEMINI_API_KEY`, `CLOUDFLARE_*`, and so on) and `IMAGE_PROVIDER`
     if you want image generation. The app works without them.
   - `JWT_SECRET` is generated for you.
4. Wait for the first deploy, then open `https://<your-service>.onrender.com/api/health`.
   It should answer `{"ok":true,"storage":"postgres",...}`. If it says `503`, the
   message names the variable that is wrong (usually `DATABASE_URL`).

## 3. Point the client at the API (Vercel)

1. In the Vercel project for the client, open **Settings > Environment Variables**.
2. Add `VITE_API_URL` with the Render address from step 2, for example
   `https://inkspin-api.onrender.com` (no trailing slash).
3. Redeploy the client. Vite bakes this value in at build time, so a redeploy is
   required every time it changes.

## 4. Lock down CORS

1. Copy the client's Vercel address, for example `https://inkspin.vercel.app`.
2. In Render, set `CORS_ORIGIN` to that address and save. Redeploy.

Without this, any website can call the API. That is harmless for a demo, but
set it before sharing the link.

## Checking it works

- Sign up in the client, save a design, then reload the page. The design should
  still be there, and the health check should still show `"storage":"postgres"`.
- The first load after a quiet period is slow because Render is waking up.

## Running the same image elsewhere

`server/Dockerfile` is a standard image, so it runs on Koyeb, Fly.io, Railway or
your own machine. Set the same variables and expose port `8080` (or `PORT`).
Keep `TRUST_PROXY=1` when the host puts a proxy in front of the container.

```bash
docker build -t inkspin-api ./server
docker run -p 8080:8080 -e DATABASE_URL=... -e JWT_SECRET=... -e TRUST_PROXY=1 inkspin-api
```
