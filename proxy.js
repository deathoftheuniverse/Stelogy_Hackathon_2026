import { NextResponse } from 'next/server';

// Accès public temporaire (tunnel Cloudflare, ex. démonstration) : depuis Internet, seules les pages
// ouvertes depuis un e-mail sont servies (lien de signature, réinitialisations). L'application complète
// reste accessible uniquement en local. TUNNEL_FULL_ACCESS=true lève cette restriction.
const PUBLIC = [/^\/sign\/[A-Za-z0-9_-]+$/, /^\/login\/reset$/, /^\/signatures\/reset$/];

export function proxy(request) {
  const isCandidate = request.nextUrl.pathname === '/candidature';
  // External intake is opt-in; local testing remains available.
  const isPublic =
    PUBLIC.some(r => r.test(request.nextUrl.pathname)) ||
    (isCandidate &&
      (!request.headers.get('cf-connecting-ip') || process.env.CANDIDATE_PORTAL_PUBLIC === 'true'));
  if (isPublic) {
    // Pages ouvertes depuis un e-mail : affichées seules, sans le menu de l'application (voir app/layout.js).
    const headers = new Headers(request.headers);
    headers.set('x-stelogy-bare', '1');
    return NextResponse.next({ request: { headers } });
  }
  if (!request.headers.get('cf-connecting-ip') || process.env.TUNNEL_FULL_ACCESS === 'true')
    return NextResponse.next();
  return new NextResponse('Not found', { status: 404, headers: { 'content-type': 'text/plain' } });
}

// Ressources techniques (_next) et fichiers statiques (logo…) toujours servis.
export const config = { matcher: ['/((?!_next/|[^/]+\\.[a-z0-9]+$).*)'] };
