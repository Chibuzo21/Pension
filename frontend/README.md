# BPMLVS Pension Management

Next.js application for pensioner registration, self-service, biometric verification, death claims, and administrative review. The app uses Clerk for sign-in, Convex for data and file storage, and a Python FastAPI service for biometric inference.

## Local setup

1. Copy `.env.example` to `.env.local` and fill in the Clerk, Convex, and biometric service values.
2. In the Clerk dashboard, create a JWT template named `convex` for Convex authentication.
3. Set `CLERK_JWT_ISSUER_DOMAIN` in the Convex deployment environment to the issuer URL for the same Clerk instance. Use the production issuer for production and the development issuer for development.
4. Configure the Clerk webhook to call the Convex `/api/clerk-webhook` endpoint and set its signing secret in Convex.
5. Install the frontend dependencies and run `npm run dev` from this directory.
6. Start the Python service from the repository root with `backend/start.ps1`, or use `npm run dev:api` from this directory. Use the same `BIOMETRIC_SERVICE_API_KEY` in both services.

The biometric service requires `BIOMETRIC_SERVICE_API_KEY` for enrollment, verification, and debug routes. Set `ALLOWED_ORIGINS` to the exact frontend origin only when a browser needs to call a public service route such as `/phrases`.

## Main scripts

- `npm run dev` starts the Next.js development server.
- `npm run build` creates the production build.
- `npm run lint` checks the frontend source.
- `npm run dev:api` starts the local FastAPI biometric service.

## Deployment notes

Set production Clerk keys and the production `CLERK_JWT_ISSUER_DOMAIN` together. Configure the matching Convex deployment, webhook secret, Resend key, biometric service URL, and service API key in the hosting environment. Never expose `BIOMETRIC_SERVICE_API_KEY`, `CLERK_SECRET_KEY`, or `CLERK_WEBHOOK_SECRET` through a `NEXT_PUBLIC_` variable.
