# SquareUp

SquareUp is a group expense-sharing application built with Vite and Amplify.

## Development

- Install dependencies: `npm ci`
- Start the development server: `npm run dev`
- Run tests: `npm test`
- Build: `npm run build`

The client needs `AMPLIFY_BACKEND_URL` and `AMPLIFY_BACKEND_PUBLISHABLE_KEY` when running locally; deployments provide them during the build.

## Code organization

- `src/main.js` initializes the application.
- `src/app/` contains application-wide navigation and action handling.
- `src/features/` groups functionality and its tests by domain.
- `src/shared/` contains shared utilities and their tests.
- `migrations/` contains database schema migrations.