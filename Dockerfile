FROM node:24-bookworm-slim
WORKDIR /app
RUN chown node:node /app
USER node
COPY --chown=node:node package*.json ./
RUN npm ci --include=dev
COPY --chown=node:node . .
CMD ["npm", "run", "dev:api"]
