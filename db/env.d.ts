declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
    GOOGLE_CLIENT_ID: string;
    GOOGLE_CLIENT_SECRET: string;
    ALLOWED_EMAILS?: string;
    SESSION_TTL_DAYS?: string;
    APP_ORIGIN?: string;
  }
}
