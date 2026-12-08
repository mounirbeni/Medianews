FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
RUN mkdir -p /data /uploads && chown -R node:node /data /uploads
USER node
ENV DATABASE_PATH=/data/mbnnews.db UPLOAD_DIR=/uploads PORT=3000
VOLUME ["/data", "/uploads"]
EXPOSE 3000
CMD ["npm", "start"]
