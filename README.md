# KodiPoint: Property Management System (API)

<p align="center">
  <a href="#" target="blank"><img src="./kodipoint-logo.png" width="360" alt="Kodipoint Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

## Description

Real estate properties management system. Entails registration of an account for the user(real estate manager). The user is also able to manage tenants and their properties. The user can invoice the tenants attached to a property based on the property rent or other service charges attached to that property. The user can also generate receipts for invoices created and paid by a tenant. The system is able to track income over each of the properties over time the same as to the tenants invoicing and payment records.

## Project setup

```bash
$ npm install
```

### Define models contract (schema) Prisma:8

File location:
```angular2html
src/prisma/contract.prisma
```

For example:
```angular2html
model User {
    id           Uuid   @id @default(uuid())
    email        String @unique
    passwordHash String @map("password_hash")
    firstName    String @map("first_name")
    lastName     String @map("last_name")
    phone        String

    createdAt temporal.createdAt() @map("created_at")
    updatedAt temporal.updatedAt() @map("updated_at")

    @@map("users")
}
```

### Emit the contract

After creating/modifying the contract:
```bash
npm run prisma:emit
```
### Initialize PostgreSQL database
This generates the Prisma runtime artifacts. If this is a new/empty database:

```bash
npm run prisma:db-init
```

### Update database
This generates the Prisma runtime artifacts when updating an exiting database.

```bash
npm run prisma:db-update
```

The Prisma 8 workflow is essentially:
```angular2html
contract.prisma
↓
contract emit
↓
generated Prisma client
```
The contract must be emitted before database operations such as migration planning.

## Compile and run the project

```bash
# development
$ npm run start

# watch mode
$ npm run start:dev

# production mode
$ npm run start:prod
```

## Swagger documentation
To view the swagger documentation, navigate to http://localhost:3000/api/docs (locally).
Your will first have the project running locally.

## Run tests

```bash
# unit tests
$ npm run test

# e2e tests
$ npm run test:e2e

# test coverage
$ npm run test:cov
```

## Deployment with Portainer

You can deploy this API to a Docker host using [Portainer](https://www.portainer.io) and the **Web Editor** option, which deploys a Docker Compose stack without needing files on disk.

### Steps

1. In Portainer, go to **Stacks** → **Add stack**.
2. Give the stack a name (e.g. `kodipoint-api`).
3. Under **Deployment method**, choose **Web editor**.
4. Paste the Docker Compose configuration below into the editor.
5. Add your environment variables in the **Environment variables** section below the editor (or leave them empty and fill in the defaults).
6. Click **Deploy the stack**.

### Docker Compose configuration

```yaml
services:
  api:
    image: nascal3/kodipoint-nest-api:latest
    environment:
      NODE_ENV: production
      PORT: 3000
      DATABASE_URL: postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@postgres:5432/${POSTGRES_DB}
      RABBITMQ_URL: amqp://rabbitmq:5672
      REDIS_URL: redis://redis:6379
      JWT_SECRET: ${JWT_SECRET}
      JWT_EXPIRES_IN: ${JWT_EXPIRES_IN:-24h}
      AFRICASTALKING_USERNAME: ${AFRICASTALKING_USERNAME}
      AFRICASTALKING_API_KEY: ${AFRICASTALKING_API_KEY}
      SMS_PROVIDER: ${SMS_PROVIDER:-africas_talking}
      SMTP_HOST: ${SMTP_HOST}
      SMTP_PORT: ${SMTP_PORT:-587}
      SMTP_SECURE: ${SMTP_SECURE:-false}
      SMTP_USER: ${SMTP_USER}
      SMTP_PASS: ${SMTP_PASS}
      MAIL_FROM: ${MAIL_FROM}
      GOOGLE_CLIENT_ID: ${GOOGLE_CLIENT_ID}
      GOOGLE_CLIENT_SECRET: ${GOOGLE_CLIENT_SECRET}
      GOOGLE_CALLBACK_URL: ${GOOGLE_CALLBACK_URL}
      FRONTEND_URL: ${FRONTEND_URL}
    expose:
      - "3000"
    depends_on:
      postgres:
        condition: service_healthy
      rabbitmq:
        condition: service_healthy
      redis:
        condition: service_healthy
    restart: unless-stopped

  nginx:
    image: nginx:1.27-alpine
    ports:
      - "${NGINX_HTTP_PORT:-8080}:80"
    configs:
      - source: nginx_conf
        target: /etc/nginx/conf.d/default.conf
    depends_on:
      - api
    restart: unless-stopped

  postgres:
    image: postgres:15-alpine
    environment:
      POSTGRES_DB: ${POSTGRES_DB:-kodipoint}
      POSTGRES_USER: ${POSTGRES_USER:-kodipoint}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:-kodipoint}
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U $${POSTGRES_USER} -d $${POSTGRES_DB}"]
      interval: 5s
      timeout: 5s
      retries: 10
    restart: unless-stopped

  rabbitmq:
    image: rabbitmq:4-management-alpine
    volumes:
      - rabbitmq_data:/var/lib/rabbitmq
    healthcheck:
      test: ["CMD", "rabbitmq-diagnostics", "-q", "ping"]
      interval: 5s
      timeout: 5s
      retries: 10
    restart: unless-stopped

  redis:
    image: redis:7-alpine
    volumes:
      - redis_data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      timeout: 5s
      retries: 10
    restart: unless-stopped

configs:
  nginx_conf:
    content: |
      server_tokens off;
      map $$http_upgrade $$connection_upgrade {
          default upgrade;
          '' close;
      }
      upstream kodipoint_api {
          server api:3000;
          keepalive 32;
      }
      server {
          listen 80;
          server_name _;
          client_max_body_size 10m;
          gzip on;
          gzip_vary on;
          gzip_min_length 1024;
          gzip_types application/json application/javascript text/plain text/css text/xml application/xml;
          location / {
              proxy_pass http://kodipoint_api;
              proxy_http_version 1.1;
              proxy_set_header Upgrade $$http_upgrade;
              proxy_set_header Connection $$connection_upgrade;
              proxy_set_header Host $$host;
              proxy_set_header X-Real-IP $$remote_addr;
              proxy_set_header X-Forwarded-For $$proxy_add_x_forwarded_for;
              proxy_set_header X-Forwarded-Proto $$scheme;
              proxy_connect_timeout 10s;
              proxy_send_timeout 60s;
              proxy_read_timeout 60s;
          }
      }

volumes:
  postgres_data:
  rabbitmq_data:
  redis_data:
```

### Environment variables

Set the following variables in Portainer's **Environment variables** section when deploying the stack:

```env
NODE_ENV=production

# The KodiPoint FrontEnd URL:
FRONTEND_URL=http://kodipoint-frontend:4200

# Port used to access the API through nginx:
NGINX_HTTP_PORT=80

# PostgreSQL configs:
POSTGRES_USER=kodipoint
POSTGRES_PASSWORD=kodipoint
POSTGRES_DB=kodipoint

# Auth process configs:
JWT_SECRET="replace-with-a-long-random-secret"
JWT_EXPIRES_IN="24h"

# SMS client configs:
AFRICASTALKING_USERNAME=<your_set_user_name>
AFRICASTALKING_API_KEY=<your_api_key>
SMS_PROVIDER="africas_talking"

# SMTP for Email sending configs:
SMTP_HOST=<your_smtp_host>
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=<your_smtp_user_name>
SMTP_PASS=<your_smtp_password>
MAIL_FROM=<email to show on "From" e.g "mail <mail@mail.com>">

# Google configs:
GOOGLE_CLIENT_ID=<your_client_ID>
GOOGLE_CLIENT_SECRET=<your_client_key>
GOOGLE_CALLBACK_URL=<http://your-backend-url:8080/api/v1/auth/google/redirect>
```

> **Note:** The API is not exposed directly to the host. The `nginx` service publishes port `NGINX_HTTP_PORT` (default `8080`) and reverse-proxies to the API. Replace the placeholder values with your real credentials before deploying.

## Deployment

When you're ready to deploy your NestJS application to production, there are some key steps you can take to ensure it runs as efficiently as possible. Check out the [deployment documentation](https://docs.nestjs.com/deployment) for more information.

If you are looking for a cloud-based platform to deploy your NestJS application, check out [Mau](https://mau.nestjs.com), our official platform for deploying NestJS applications on AWS. Mau makes deployment straightforward and fast, requiring just a few simple steps:

```bash
$ npm install -g @nestjs/mau
$ mau deploy
```

With Mau, you can deploy your application in just a few clicks, allowing you to focus on building features rather than managing infrastructure.

## Observability

In production applications, observability is essential for understanding how your system behaves, detecting issues early, and maintaining reliable performance.

[NestJS Observe](https://observe.nestjs.com) automatically instruments your NestJS application, giving you deep visibility into your system with minimal setup:

- **Distributed tracing:** Follow requests across services and understand how they flow through your system.
- **Waterfall analysis:** Visualize request execution and identify slow operations, bottlenecks, and unexpected delays.
- **Performance analysis:** Analyze application performance in real time and quickly pinpoint areas that need optimization.
- **Metrics:** Track key application and infrastructure metrics to understand system health and performance trends.
- **Logging:** Centralize and correlate logs with traces and other telemetry to make debugging easier.
- **Error tracking:** Detect errors quickly and investigate their root causes with the surrounding context.
- **SLA monitoring:** Track service-level objectives and identify when your application is approaching or exceeding defined thresholds.
- **Alarms and alerts:** Set up alerts for critical errors, performance degradation, SLA violations, and other anomalies so your team can react quickly.

This project is already instrumented. Create a free account at [observe.nestjs.com](https://observe.nestjs.com), add an application, and paste the generated app key and secret into the `ObserveModule.forRoot()` call in `src/app.module.ts`.

The free plan needs no payment details and covers 300,000 events a month. You can also browse the [live demo](https://www.observe-demo.nestjs.com/dashboard) first - the whole dashboard over a busy service's data, with nothing to install.

## Resources

Check out a few resources that may come in handy when working with NestJS:

- Visit the [NestJS Documentation](https://docs.nestjs.com) to learn more about the framework.
- For questions and support, please visit our [Discord channel](https://discord.gg/G7Qnnhy).
- To dive deeper and get more hands-on experience, check out our official video [courses](https://courses.nestjs.com/).
- Deploy your application to AWS with the help of [NestJS Mau](https://mau.nestjs.com) in just a few clicks.
- Auto-instrument your application with [NestJS Observe](https://observe.nestjs.com). Distributed tracing, metrics, and logging made easy. Error tracking and performance monitoring for your NestJS applications.
- Visualize your application graph and interact with the NestJS application in real-time using [NestJS Devtools](https://devtools.nestjs.com).
- Need help with your project (part-time to full-time)? Check out our official [enterprise support](https://enterprise.nestjs.com).
- To stay in the loop and get updates, follow us on [X](https://x.com/nestframework) and [LinkedIn](https://linkedin.com/company/nestjs).
- Looking for a job, or have a job to offer? Check out our official [Jobs board](https://jobs.nestjs.com).

## Support

Nest is an MIT-licensed open source project. It can grow thanks to the sponsors and support by the amazing backers. If you'd like to join them, please [read more here](https://docs.nestjs.com/support).

## Stay in touch

- Author - [Caleb Nasio](mailto:calebnasio@proton.me)
- Profile - [linkedin.com/in/caleb-nasio/](https://www.linkedin.com/in/caleb-nasio/)

## License

Nest is [MIT licensed](https://github.com/nestjs/nest/blob/master/LICENSE).
