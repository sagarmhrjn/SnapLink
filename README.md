# SnapLink - URL Shortener

A full-stack URL shortener built with Angular 19, NestJS, and PostgreSQL.

## Features

- Create short URLs with optional custom aliases, titles, and expiration dates
- List, search, pause, re-enable, and delete short URLs
- Redirect short codes to their original destinations
- Track clicks, unique visitors, daily activity, referrers, and recent clicks
- Responsive Angular interface divided into focused standalone components
- Reactive HTTP flows subscribe through Angular's `AsyncPipe` instead of imperative `subscribe()` calls
- URL validation, reserved aliases, rate limiting, CORS, and security headers

## System Design Diagram

### Component Architecture

```mermaid
flowchart LR
    User["User / Browser"]

    subgraph Frontend["Angular 19 Client"]
        Header["AppHeaderComponent"]
        Form["ShortenUrlFormComponent"]
        Table["LinkListComponent"]
        Analytics["AnalyticsPanelComponent"]
        State["AppComponent + RxJS/Signals"]
        Api["UrlApiService"]

        Header --> State
        Form --> State
        Table --> State
        Analytics --> State
        State --> Api
    end

    subgraph Backend["NestJS API"]
        Controller["UrlsController"]
        Redirect["RedirectController"]
        Service["UrlsService"]
        Validator["URL + DTO Validation"]

        Controller --> Validator
        Redirect --> Validator
        Validator --> Service
    end

    subgraph Storage["PostgreSQL"]
        Urls[("urls")]
        ClickEvents[("click_events")]
    end

    User -->|HTTP :4200| Frontend
    Api -->|REST /api/v1/urls| Controller
    User -->|GET /:code| Redirect
    Service --> Urls
    Service --> ClickEvents
    Redirect -->|302 Redirect| User
```

### URL Creation and Redirect Flow

```mermaid
sequenceDiagram
    actor User
    participant Angular
    participant API as NestJS API
    participant DB as PostgreSQL

    User->>Angular: Enter destination and submit
    Angular->>API: POST /api/v1/urls
    API->>API: Validate URL and custom alias
    API->>DB: Check alias and insert URL
    DB-->>API: URL record
    API-->>Angular: Short URL metadata
    Angular-->>User: Display and copy short link

    User->>API: GET /:code
    API->>DB: Find URL by short code
    DB-->>API: URL status and destination
    API->>API: Check active and expiration state
    API-->>User: 302 redirect
    API-->>DB: Asynchronously increment clicks and save event
```

### Docker Deployment

```mermaid
flowchart TB
    Browser["Browser"]
    Nginx["Angular served by Nginx<br/>Port 4200"]
    Nest["NestJS API<br/>Port 3001"]
    Postgres["PostgreSQL 16<br/>Port 5432"]

    Browser -->|Static SPA| Nginx
    Browser -->|REST and redirects| Nest
    Nest -->|TypeORM| Postgres
```

## Project Structure

```text
bit.ly/
├── README.md
├── docker-compose.yml
├── .env.example
├── client/
│   ├── Dockerfile
│   ├── nginx.conf
│   ├── package.json
│   └── src/
│       └── app/
│           ├── app.component.ts
│           ├── app.component.html
│           ├── app.component.css
│           ├── app.config.ts
│           ├── components/
│           │   ├── app-header/
│           │   ├── shorten-url-form/
│           │   ├── link-list/
│           │   └── analytics-panel/
│           ├── models/
│           │   └── url.model.ts
│           └── services/
│               └── url-api.service.ts
└── server/
    ├── Dockerfile
    ├── package.json
    └── src/
        ├── app.module.ts
        ├── main.ts
        └── urls/
            ├── dto/
            │   ├── create-url.dto.ts
            │   ├── list-urls-query.dto.ts
            │   ├── short-code-param.dto.ts
            │   └── toggle-status.dto.ts
            ├── urls.controller.ts
            ├── urls.service.ts
            ├── urls.module.ts
            ├── url.entity.ts
            ├── click-event.entity.ts
            ├── url-validator.util.ts
            ├── short-code.util.ts
            └── *.spec.ts
```

## Angular Components

- `AppComponent` coordinates API calls and application state
- `AppHeaderComponent` shows aggregate link statistics
- `ShortenUrlFormComponent` validates and submits URL creation requests
- `LinkListComponent` renders search and URL management controls
- `AnalyticsPanelComponent` displays click and referrer analytics
- `UrlApiService` provides typed HTTP operations for the REST API

## REST API

All management endpoints use the `/api/v1/urls` prefix.

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/v1/urls` | Create a short URL |
| `GET` | `/api/v1/urls` | List and search URLs |
| `GET` | `/api/v1/urls/:code` | Fetch URL metadata |
| `GET` | `/api/v1/urls/:code/analytics` | Fetch URL analytics |
| `PATCH` | `/api/v1/urls/:code/status` | Enable or pause a short URL |
| `DELETE` | `/api/v1/urls/:code` | Delete a short URL |
| `GET` | `/:code` | Redirect and record a click |
| `GET` | `/health` | Check API and database health |

The API runs on `http://localhost:3001` during local development.

## Local Development

### 1. Start PostgreSQL

Ensure PostgreSQL is available and a database named `url_shortener` exists.

```bash
docker run --name snaplink-postgres \
  -e POSTGRES_USER=shortener \
  -e POSTGRES_PASSWORD=shortener_pass \
  -e POSTGRES_DB=url_shortener \
  -p 5432:5432 \
  -d postgres:16
```

Configure `DATABASE_URL` in the server environment if the local credentials differ from the defaults.

### 2. Start the NestJS server

```bash
cd server
npm install
npm run start:dev
```

The server listens on port `3001` by default.

### 3. Start the Angular client

```bash
cd client
npm install
npm start
```

Open `http://localhost:4200`.

## Environment Variables

Copy `.env.example` to `.env` for Docker Compose database variables:

```bash
cp .env.example .env
```

The server also supports these environment variables:

| Variable | Description | Default |
|---|---|---|
| `PORT` | NestJS listening port | `3001` |
| `BASE_URL` | Public short-link base URL | `http://localhost:3001` |
| `DATABASE_URL` | PostgreSQL connection URL | Local Docker database URL |
| `CORS_ORIGINS` | Comma-separated allowed origins | `http://localhost:4200` |
| `IP_HASH_SALT` | Salt used for hashed visitor IP addresses | Development-only fallback |
| `DB_SYNCHRONIZE` | Automatically synchronize TypeORM entities | `true` |

## Build and Test

### Angular

```bash
cd client
npm run build
npm test
```

### NestJS

```bash
cd server
npm run build
npm test
```
