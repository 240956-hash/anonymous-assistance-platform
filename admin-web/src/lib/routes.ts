// Addresses of the web (AAP-76). The admin section lives under /admin; every
// other address is the specialist's request list. The open request is still
// kept in memory, never in the address.
//
// Who may see what: the admin sees only the admin section (the admin has no
// access to requests, docs/security/roles.md), a specialist only the
// requests. A specialist who opens an /admin address gets «no access», not
// the section. The server checks every admin action anyway, so this is about
// what is shown, not what is allowed.

export type AdminSection = 'specialists' | 'prompts' | 'help-points' | 'guides' | 'resources';

export const ADMIN_SECTIONS: { section: AdminSection; label: string }[] = [
  { section: 'specialists', label: 'Специалисты' },
  { section: 'prompts', label: 'Промпты AI-юриста' },
  { section: 'help-points', label: 'Пункты помощи' },
  { section: 'guides', label: 'Инструкции' },
  { section: 'resources', label: 'Материалы' },
];

export type Route = { kind: 'requests' } | { kind: 'admin'; section: AdminSection };

export type Role = 'admin' | 'specialist';

export type View = Route | { kind: 'adminDenied' };

const ADMIN_PREFIX = '/admin';

export function parseRoute(pathname: string): Route {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path !== ADMIN_PREFIX && !path.startsWith(`${ADMIN_PREFIX}/`)) {
    return { kind: 'requests' };
  }
  const name = path.slice(ADMIN_PREFIX.length + 1);
  const known = ADMIN_SECTIONS.find((item) => item.section === name);
  return { kind: 'admin', section: known ? known.section : 'specialists' };
}

export function routePath(route: Route): string {
  return route.kind === 'admin' ? `${ADMIN_PREFIX}/${route.section}` : '/';
}

// What a signed-in account sees at a route.
export function viewFor(route: Route, role: Role): View {
  if (role === 'admin') {
    return route.kind === 'admin' ? route : { kind: 'admin', section: 'specialists' };
  }
  return route.kind === 'admin' ? { kind: 'adminDenied' } : route;
}
