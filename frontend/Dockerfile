FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG API_PORT=8000
ARG VOICE_PORT=8765
ENV VITE_API_URL=http://127.0.0.1:${API_PORT} \
    VITE_VOICE_WS_URL=ws://127.0.0.1:${VOICE_PORT}
RUN npm run build

FROM nginx:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
