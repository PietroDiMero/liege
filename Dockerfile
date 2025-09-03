FROM node:20-slim
WORKDIR /app
# Install build dependencies for native sqlite3
RUN apt-get update \
	&& apt-get install -y --no-install-recommends python3 build-essential \
	&& rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev \
	&& npm rebuild sqlite3 --build-from-source \
	&& npm cache clean --force || true
COPY . .
ENV NODE_ENV=production
ENV PORT=8080
EXPOSE 8080
CMD ["node","server/index.js"]
