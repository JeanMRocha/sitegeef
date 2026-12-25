import Link from 'next/link';

type FinanceSettingsArea = 'biblioteca' | 'livraria';

export function FinanceSettingsTabs({ active }: { active: FinanceSettingsArea }) {
  const tabs: Array<{ id: FinanceSettingsArea; label: string; href: string }> = [
    { id: 'biblioteca', label: 'Biblioteca', href: '/admin/financeiro/configuracoes/biblioteca' },
    { id: 'livraria', label: 'Livraria', href: '/admin/financeiro/configuracoes/livraria' },
  ];

  return (
    <nav className="admin-context-menu" aria-label="Configurações financeiras por módulo">
      {tabs.map((tab) => (
        <Link
          key={tab.id}
          href={tab.href}
          className={`admin-context-menu-item${active === tab.id ? ' active' : ''}`}
          aria-current={active === tab.id ? 'page' : undefined}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
