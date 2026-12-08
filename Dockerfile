FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 DATA_DIR=/data PORT=4173
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY server ./server
COPY contracts/midnight/runtime ./contracts/midnight/runtime
COPY contracts/cardano/plutus.json ./contracts/cardano/plutus.json
RUN mkdir /data && chown node:node /data
USER node
EXPOSE 4173
CMD ["node","server/index.mjs"]
