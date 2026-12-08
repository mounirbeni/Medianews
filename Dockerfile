FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
RUN mkdir -p /data && chown -R node:node /data
USER node
# Set DATABASE_URL for PostgreSQL; otherwise embedded PGlite is stored in /data
ENV DATABASE_PATH=/data/pgdata PORT=3000
VOLUME ["/data"]
EXPOSE 3000
CMD ["npm", "start"]
