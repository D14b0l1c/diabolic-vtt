FROM node:22-alpine
WORKDIR /app
COPY app/server.js ./
COPY app/client ./client
COPY app/engine ./engine
COPY app/monster-profiles ./monster-profiles
COPY app/catalogs ./catalogs
COPY LICENSE LICENSE-CONTENT LICENSE-SRD.md THIRD-PARTY-NOTICES.md ./licenses/
ENV PORT=3000 CONTENT_DIR=/content DATA_DIR=/data
RUN mkdir -p /data/uploads && chown -R node:node /data
USER node
EXPOSE 3000
CMD ["node", "server.js"]
