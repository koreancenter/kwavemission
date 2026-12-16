/**
 * Cloudflare Pages Edge Middleware — Root File Exposure Lockout
 *
 * Because pages_build_output_dir = ".", this middleware blocks public HTTP access
 * to internal source directories, build scripts, config files, and local DB artifacts
 * while passing all public routes, /assets/*, /api/*, /blog/*, /admin.html,
 * /official.html, /robots.txt, and /k-alliance* through untouched.
 */

const BLOCKED_EXACT_PATHS = new Set([
  '/src',
  '/scripts',
  '/docs',
  '/functions',
  '/.github',
  '/.vscode',
  '/node_modules',
  '/wrangler.toml',
  '/package.json',
  '/package-lock.json',
  '/tailwind.config.js',
  '/design.md',
  '/readme.md',
  '/.gitignore',
  '/.env',
  '/.env.example',
  '/.continueignore',
  '/kwave.db',
  '/.dev.vars'
]);

const BLOCKED_PREFIXES = [
  '/src/',
  '/scripts/',
  '/docs/',
  '/.github/',
  '/.vscode/',
  '/node_modules/',
  '/functions/',
  '/.git/',
  '/.wrangler/',
  '/.dev.vars.'
];

function normalizePathname(rawPathname) {
  let decoded = String(rawPathname || '/');
  try {
    decoded = decodeURIComponent(decoded);
  } catch {
    return null;
  }
  return decoded
    .replace(/\\/g, '/')
    .replace(/\/{2,}/g, '/')
    .toLowerCase();
}

function isBlockedInternalPath(pathname) {
  if (!pathname) return true;

  if (BLOCKED_EXACT_PATHS.has(pathname)) {
    return true;
  }

  for (const prefix of BLOCKED_PREFIXES) {
    if (pathname.startsWith(prefix)) {
      return true;
    }
  }

  // Block any hidden SQLite / database or env files at root
  if (
    pathname.endsWith('.db') ||
    pathname.endsWith('.sqlite') ||
    pathname.endsWith('.sqlite3') ||
    pathname.startsWith('/.env.')
  ) {
    return true;
  }

  return false;
}

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const normalized = normalizePathname(url.pathname);

  if (isBlockedInternalPath(normalized)) {
    return new Response('Not Found', {
      status: 404,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff'
      }
    });
  }

  return context.next();
}
