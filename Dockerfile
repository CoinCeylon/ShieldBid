FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 DATA_DIR=/data PORT=4173
COPY --from=build /app/dist ./dist
COPY server ./server
RUN mkdir /data && chown node:node /data
USER node
EXPOSE 4173
CMD ["node","server/index.mjs"]
