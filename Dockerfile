FROM node:24-bookworm-slim AS web
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-fund --no-audit
COPY tsconfig.json vite.config.ts index.html ./
COPY src src
COPY data data
RUN npm run build

FROM debian:bookworm-slim AS api
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates cmake gcc g++ make && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY server server
RUN cmake -S server -B build -DCMAKE_BUILD_TYPE=Release -DBUILD_TESTING=OFF && \
    cmake --build build --parallel 2

FROM debian:bookworm-slim
WORKDIR /app
RUN mkdir /state && chown 10001:10001 /state
COPY --from=web /app/dist dist
COPY --from=api /app/build/bin/snab ./snab
COPY data data
USER 10001:10001
ENV HOST=0.0.0.0 PORT=8080 DB_PATH=/state/snab.sqlite
EXPOSE 8080
CMD ["./snab"]
