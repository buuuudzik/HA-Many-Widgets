FROM node:24-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY cards ./cards
COPY tools ./tools
COPY web/gate-config.mjs web/pie-config.mjs web/locale.mjs web/server-usage-config.mjs web/device-stability-config.mjs web/presence-house-config.mjs web/wifi-share-config.mjs ./web/
RUN npm run build

FROM node:24-alpine
WORKDIR /app
COPY server.mjs dashboard-loader.js ./
ENV MANY_WIDGETS_CONFIG=/homeassistant MANY_WIDGETS_INGRESS_ONLY=1
COPY web ./web
COPY --from=build /app/web/bundled ./web/bundled
EXPOSE 8099
CMD ["node", "server.mjs"]
