# Hotel Management System – Back End

Node.js + Express REST API.

## Architecture

```
src/
  config/        environment & shared clients
  models/        data models (Prisma model access)
  routes/        express routers (URL -> controller)
  controllers/   HTTP layer: read request, call service, send response
  services/      business logic
  validators/    zod schemas
  middlewares/   auth, validation, error handling
  utils/         helpers
```

## Getting started

```bash
npm install
cp .env.example .env
npm run dev
```
