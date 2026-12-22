import { describe, expect, it } from 'vitest';

import { parseRoute, routePath, viewFor } from './routes';

describe('parseRoute', () => {
  it('reads the admin sections', () => {
    expect(parseRoute('/admin/prompts')).toEqual({ kind: 'admin', section: 'prompts' });
    expect(parseRoute('/admin/help-points/')).toEqual({ kind: 'admin', section: 'help-points' });
  });

  it('opens the specialists section for /admin and unknown sections', () => {
    expect(parseRoute('/admin')).toEqual({ kind: 'admin', section: 'specialists' });
    expect(parseRoute('/admin/whatever')).toEqual({ kind: 'admin', section: 'specialists' });
  });

  it('treats every other address as the request list', () => {
    expect(parseRoute('/')).toEqual({ kind: 'requests' });
    expect(parseRoute('/administration')).toEqual({ kind: 'requests' });
    expect(parseRoute('/requests/admin')).toEqual({ kind: 'requests' });
  });

  it('round-trips with routePath', () => {
    expect(parseRoute(routePath({ kind: 'admin', section: 'guides' }))).toEqual({ kind: 'admin', section: 'guides' });
    expect(routePath({ kind: 'requests' })).toBe('/');
  });
});

describe('viewFor: the admin section is only for the admin', () => {
  it('opens a section for the admin', () => {
    expect(viewFor({ kind: 'admin', section: 'resources' }, 'admin')).toEqual({ kind: 'admin', section: 'resources' });
  });

  it('sends the admin from the request list to the admin section', () => {
    expect(viewFor({ kind: 'requests' }, 'admin')).toEqual({ kind: 'admin', section: 'specialists' });
  });

  it('denies every admin address to a specialist', () => {
    for (const path of ['/admin', '/admin/specialists', '/admin/prompts', '/admin/guides', '/admin/x']) {
      expect(viewFor(parseRoute(path), 'specialist')).toEqual({ kind: 'adminDenied' });
    }
  });

  it('shows the request list to a specialist', () => {
    expect(viewFor({ kind: 'requests' }, 'specialist')).toEqual({ kind: 'requests' });
  });
});
