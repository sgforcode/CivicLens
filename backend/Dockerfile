FROM node:24.18.0
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci
COPY . .

EXPOSE 4001
CMD ["sh", "-c", "npm run migrate && exec npm start"]
