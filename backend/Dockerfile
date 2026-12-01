# One Dockerfile for the gateway and every service.
# docker-compose passes SERVICE_PATH, e.g. "gateway" or "services/user-service".
FROM node:22-alpine

WORKDIR /app

# Copy the whole monorepo (node_modules/.env are excluded by .dockerignore)
# and install production dependencies for all workspaces.
COPY . .
RUN npm ci --omit=dev

ARG SERVICE_PATH
ENV SERVICE_PATH=${SERVICE_PATH}

CMD ["sh", "-c", "node $SERVICE_PATH/server.js"]
