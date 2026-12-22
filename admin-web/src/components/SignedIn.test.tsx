import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

// The screens are only rendered here, so no request is made: effects do not
// run in a static render.
vi.mock('../lib/supabase', () => ({ supabase: {} }));

const { default: SignedIn } = await import('./SignedIn');
type Props = Parameters<typeof SignedIn>[0];

const specialist: Props['auth'] = {
  kind: 'ready',
  account: { kind: 'specialist', specialist: { role: 'lawyer', displayName: 'Юрист А' }, mustChangePassword: false },
  changingPassword: false,
};
const admin: Props['auth'] = { kind: 'ready', account: { kind: 'admin' }, changingPassword: false };

function render(auth: Props['auth'], path: string): string {
  return renderToStaticMarkup(
    <SignedIn auth={auth} path={path} navigate={() => {}} setAuth={() => {}} onSignOut={() => {}} />,
  );
}

describe('access to the admin section', () => {
  it('shows the section and its menu to the admin', () => {
    const html = render(admin, '/admin/prompts');
    expect(html).toContain('Администрирование');
    expect(html).toContain('Промпты AI-юриста');
    expect(html).toContain('href="/admin/specialists"');
  });

  it('gives a specialist no link to the section', () => {
    const html = render(specialist, '/');
    expect(html).not.toContain('Администрирование');
    expect(html).not.toContain('/admin');
    expect(html).toContain('Обращения');
  });

  it('closes every admin address to a specialist', () => {
    for (const path of ['/admin', '/admin/specialists', '/admin/prompts', '/admin/help-points', '/admin/resources']) {
      const html = render(specialist, path);
      expect(html).toContain('Нет доступа');
      expect(html).not.toContain('Промпты AI-юриста');
      expect(html).not.toContain('Новый специалист');
    }
  });

  it('makes a specialist with the temporary password change it first', () => {
    const html = render(
      { ...specialist, account: { ...specialist.account, mustChangePassword: true } as Props['auth']['account'] },
      '/',
    );
    expect(html).toContain('Смените временный пароль');
    expect(html).not.toContain('Обращения');
  });
});
