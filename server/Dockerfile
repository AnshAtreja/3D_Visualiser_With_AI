# Inkspin API. Runs on any host that takes a Docker image (Render, Koyeb,
# Fly.io, Railway, a home server). Configuration comes from environment
# variables set on the host; server/.env is never copied into the image.
FROM node:20-alpine

WORKDIR /app
ENV NODE_ENV=production

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY . .

# Hosts set PORT; 8080 is the default when they don't.
EXPOSE 8080
USER node
CMD ["node", "index.js"]
