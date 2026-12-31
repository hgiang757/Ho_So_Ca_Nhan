FROM node:22-alpine

WORKDIR /app

COPY package.json server.js db.js storage.js ./
COPY public ./public

ENV NODE_ENV=production
ENV PORT=3000
ENV DATA_DIR=/data

RUN mkdir -p /data/uploads

EXPOSE 3000

CMD ["node", "--disable-warning=ExperimentalWarning", "server.js"]
