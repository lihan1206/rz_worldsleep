FROM node:20-slim

WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends netcat-openbsd openssl \
  && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm config set registry https://registry.npmmirror.com
RUN npm ci

COPY tsconfig.json ./
COPY prisma ./prisma
COPY scripts ./scripts
COPY src ./src

RUN npx prisma generate
RUN npm run build

EXPOSE 8000

CMD ["/bin/sh", "-c", "./scripts/wait-for-db.sh && npm run db:push && npm run db:seed && npm run start"]
