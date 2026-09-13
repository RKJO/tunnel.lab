# Budowane z korzenia repo (context: .), bo front potrzebuje src/, public/
# i configu Vite. Co NIE wchodzi do kontekstu — patrz .dockerignore obok
# compose.yml.
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:1.27-alpine
COPY web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
