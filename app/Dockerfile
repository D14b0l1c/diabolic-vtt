FROM node:22-alpine
WORKDIR /app
COPY server.js ./
COPY client ./client
COPY engine ./engine
COPY monster-profiles ./monster-profiles
COPY catalogs ./catalogs
ENV PORT=3000 CONTENT_DIR=/content DATA_DIR=/data
RUN mkdir -p /data/uploads && chown -R node:node /data
USER node
EXPOSE 3000
CMD ["node", "server.js"]
