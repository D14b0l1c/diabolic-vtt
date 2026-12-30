# Node 26 LTS on Alpine 3.25, pinned to the multi-platform index digest so every build gets the same base.
# Dependabot proposes patch, minor and digest updates within Node 26; a new Node major is a reviewed upgrade (docs/upgrade-guide.md).
FROM node:26.15.0-alpine3.25@sha256:86e5f875d14818ce8131f24a3e8936c20694140045b8f03b645e60534852424e
WORKDIR /app
# package.json is the app's only version source (docs/versioning.md); the image has no npm dependencies to install
COPY package.json version.js server.js openapi.json ./
COPY client ./client
COPY engine ./engine
COPY storage ./storage
COPY monster-profiles ./monster-profiles
COPY catalogs ./catalogs
# not part of the server: distribution/dvtt runs it in a container of its own (docs/installer.md)
COPY installer ./installer
# The licence notices live at the repository root, outside the ./app build context. They come from the named build
# context "licenses": docker-compose.yml sets it (additional_contexts), and a plain build passes --build-context licenses=.
# from the repository root. The root .dockerignore lets only these files into that context.
COPY --from=licenses LICENSE LICENSE-CONTENT LICENSE-SRD.md THIRD-PARTY-NOTICES.md ASSET-LICENSES.md ./licenses/
# the licences of Node.js's and Alpine's parts of this image, and where their source code is
COPY base-image-licenses ./licenses/base-image
# APP_VERSION: the version this image is built as. Optional, but when given it must be package.json's version (optionally
# with +build metadata), or the build stops. GIT_COMMIT: the commit it is built from, reported as build by /api/version.
ARG APP_VERSION=
ARG GIT_COMMIT=
RUN APP_BUILD="$GIT_COMMIT" node -e "require('./version.js').checkBuild()"
LABEL org.opencontainers.image.title="Diabolic VTT" \
      org.opencontainers.image.description="A self-hosted virtual tabletop for home games" \
      org.opencontainers.image.licenses="MIT AND CC-BY-4.0 AND CC-BY-NC-4.0" \
      org.opencontainers.image.source="https://github.com/D14b0l1c/diabolic-vtt" \
      org.opencontainers.image.version="$APP_VERSION" \
      org.opencontainers.image.revision="$GIT_COMMIT"
ENV PORT=3000 CONTENT_DIR=/content DATA_DIR=/data APP_VERSION=$APP_VERSION APP_BUILD=$GIT_COMMIT
RUN mkdir -p /data/uploads && chown -R node:node /data
USER node
EXPOSE 3000
# healthy while the server answers and can save the game (GET /api/health)
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "server.js"]
