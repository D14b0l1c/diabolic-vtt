FROM node:22-alpine
WORKDIR /app
COPY server.js openapi.json ./
COPY client ./client
COPY engine ./engine
COPY monster-profiles ./monster-profiles
COPY catalogs ./catalogs
ARG APP_VERSION=dev
ENV PORT=3000 CONTENT_DIR=/content DATA_DIR=/data APP_VERSION=$APP_VERSION
RUN mkdir -p /data/uploads && chown -R node:node /data
USER node
EXPOSE 3000
# healthy while the server answers and can save the game (GET /api/health)
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "server.js"]
