import { ADMIN_SECTIONS, routePath, type AdminSection } from '../lib/routes';
import GuidesPanel from './admin/GuidesPanel';
import PromptsPanel from './admin/PromptsPanel';
import ResourcesPanel from './admin/ResourcesPanel';
import SafePointsPanel from './admin/SafePointsPanel';
import SpecialistsPanel from './admin/SpecialistsPanel';

type Props = {
  section: AdminSection;
  onNavigate: (path: string) => void;
  onSignOut: () => void;
};

// The admin section (AAP-76). App renders it only for an account with a row
// in admins; the admin has no access to requests, so there is nothing else.
export default function AdminWorkspace({ section, onNavigate, onSignOut }: Props) {
  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-inner">
          <span className="brand">Администрирование</span>
          <span className="who">Администратор</span>
          <button type="button" className="button" onClick={onSignOut}>
            Выйти
          </button>
        </div>
        <nav className="admin-nav" aria-label="Разделы администрирования">
          <div className="admin-nav-inner">
            {ADMIN_SECTIONS.map((item) => {
              const path = routePath({ kind: 'admin', section: item.section });
              return (
                <a
                  key={item.section}
                  href={path}
                  aria-current={item.section === section ? 'page' : undefined}
                  onClick={(event) => {
                    if (!event.metaKey && !event.ctrlKey && !event.shiftKey && event.button === 0) {
                      event.preventDefault();
                      onNavigate(path);
                    }
                  }}
                >
                  {item.label}
                </a>
              );
            })}
          </div>
        </nav>
      </header>
      <main className="page">
        {section === 'specialists' && <SpecialistsPanel />}
        {section === 'prompts' && <PromptsPanel />}
        {section === 'help-points' && <SafePointsPanel />}
        {section === 'guides' && <GuidesPanel />}
        {section === 'resources' && <ResourcesPanel />}
      </main>
    </div>
  );
}
