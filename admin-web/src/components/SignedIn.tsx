import { useEffect } from 'react';

import type { Account } from '../lib/auth';
import { parseRoute, routePath, viewFor } from '../lib/routes';
import AdminWorkspace from './AdminWorkspace';
import ChangePasswordScreen from './ChangePasswordScreen';
import Workspace from './Workspace';

export type ReadyState = { kind: 'ready'; account: Account; changingPassword: boolean };

type SignedInProps = {
  auth: ReadyState;
  path: string;
  navigate: (path: string, replace?: boolean) => void;
  setAuth: (auth: ReadyState) => void;
  onSignOut: () => void;
};

// The screens of a signed-in account. What it sees at an address follows its
// role (lib/routes.ts): an /admin address opens the admin section only for
// an admin, and a specialist gets «no access» there.
export default function SignedIn({ auth, path, navigate, setAuth, onSignOut }: SignedInProps) {
  const { account } = auth;
  const view = viewFor(parseRoute(path), account.kind);

  // The admin has only the admin section: another address is replaced with
  // the section's own one.
  const adminPath = view.kind === 'admin' ? routePath(view) : null;
  useEffect(() => {
    if (adminPath && adminPath !== path) {
      navigate(adminPath, true);
    }
  }, [adminPath, path, navigate]);

  if (account.kind === 'admin') {
    return (
      <AdminWorkspace
        section={view.kind === 'admin' ? view.section : 'specialists'}
        onNavigate={(target) => navigate(target)}
        onSignOut={onSignOut}
      />
    );
  }

  if (account.mustChangePassword || auth.changingPassword) {
    return (
      <ChangePasswordScreen
        firstSignIn={account.mustChangePassword}
        onDone={() => setAuth({ kind: 'ready', account: { ...account, mustChangePassword: false }, changingPassword: false })}
        onCancel={() => (account.mustChangePassword ? onSignOut() : setAuth({ ...auth, changingPassword: false }))}
      />
    );
  }

  return (
    <Workspace
      specialist={account.specialist}
      adminDenied={view.kind === 'adminDenied'}
      onLeaveAdmin={() => navigate('/', true)}
      onChangePassword={() => setAuth({ ...auth, changingPassword: true })}
      onSignOut={onSignOut}
    />
  );
}
