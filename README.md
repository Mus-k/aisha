# aisha

Aicha Shop — Turkey Product Order Portal built with Next.js, TypeScript, and Tailwind CSS.

## Features
- Mobile-first **Product List** and **Product Slider** views with 30 classified product photos (`public/images/`)
- Numbers-only pieces input synced with a range slider and quick presets (`10`, `25`, `50`, `100`, `200` pcs)
- Independent customer order submissions persisted to Hostinger MySQL (with local JSON fallback)
- Authenticated `/admin` dashboard with PDF export (`pdf-lib`) for individual orders and all orders combined

## Vercel & Hostinger Deployment
1. Import this repository into Vercel.
2. Add the environment variables listed in `.env.example` in **Project Settings -> Environment Variables**:
   - `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD`
   - `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET`
3. Ensure Hostinger **Databases -> Remote MySQL** allows `%` (Any Host) for external access.
