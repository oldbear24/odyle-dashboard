# The static build is the same for every architecture, so it runs natively instead of under emulation.
# The Node major must match .node-version (CI reads that file; scripts/check-node-version.mjs checks this line).
# The base images are pinned by the digest of their multi-platform index; Dependabot moves tag and digest.
# A newer Go in backend/go.mod needs the digest of a Go image that has it, or the build here fails.
FROM --platform=$BUILDPLATFORM node:26-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33 AS web
WORKDIR /src
COPY package*.json ./
RUN npm ci
# What's new bundles the changelog (src/main.js imports CHANGELOG.md).
COPY index.html vite.config.js CHANGELOG.md ./
# The privacy notice is a page of the dashboard (src/privacy.js).
COPY docs/privacy.md ./docs/privacy.md
COPY src ./src
# The player card's options, which the backend checks choices against (src/card.js imports them).
COPY backend/odyle/data/cards.json ./backend/odyle/data/cards.json
COPY public ./public
ARG VITE_POCKETBASE_URL
ENV VITE_POCKETBASE_URL=$VITE_POCKETBASE_URL
RUN npm run build

# The backend cross-compiles natively too: PocketBase's SQLite driver is pure Go.
FROM --platform=$BUILDPLATFORM golang:1.27-alpine@sha256:8a75a689dd0c842764e6df05ff6d8a06fd2c2824f3668352f747bef28e6b39fa AS server
WORKDIR /src
COPY backend/go.mod backend/go.sum ./
RUN go mod download
COPY backend ./
# The dashboard is compiled in (backend/web).
COPY --from=web /src/dist ./web/dist
# Declared here, so the steps above stay cached across architectures and releases.
ARG TARGETOS
ARG TARGETARCH
# The release names the build (the Server status page shows it); a local build reads "dev".
ARG VERSION=""
ARG COMMIT=""
RUN CGO_ENABLED=0 GOOS=$TARGETOS GOARCH=$TARGETARCH go build -trimpath -ldflags="-s -w -X github.com/oldbear24/odyle-dashboard/backend/odyle.Version=$VERSION -X github.com/oldbear24/odyle-dashboard/backend/odyle.Commit=$COMMIT" -o /out/odyle . \
 && mkdir -p /out/pb/pb_data

# Distroless: the static server, CA certificates and time zones; no shell or package
# manager. It runs as user 10001, the user of the earlier Alpine image, so data volumes
# created by it stay writable; a new volume takes the ownership of /pb/pb_data from here.
FROM gcr.io/distroless/static-debian13:latest@sha256:4c2cd1dee442c9a99924a378c7c126fac8fef14771579ef567c3f2bdd7a5122a
COPY --from=server --chown=10001:10001 /out/pb /pb
COPY --from=server /out/odyle /pb/odyle
USER 10001:10001
WORKDIR /pb
EXPOSE 8090
# Docker and Compose report the container unhealthy when the backend stops answering.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 CMD ["/pb/odyle", "healthcheck"]
ENTRYPOINT ["/pb/odyle", "serve", "--http=0.0.0.0:8090"]
