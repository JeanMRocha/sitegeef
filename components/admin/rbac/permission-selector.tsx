'use client';

import { useState } from 'react';
import { filterPermissionIdsForModule, getPermissionSelectorModule } from './permission-selector-state';

type Permission = { id: string; permission_key: string; nome: string; modulo: string };

type PermissionSelectorProps = {
  permissions: Permission[];
  initialModule: string;
  initialPermissionIds?: string[];
};

export function PermissionSelector({
  permissions,
  initialModule,
  initialPermissionIds = [],
}: PermissionSelectorProps) {
  const modules = [...new Set([...permissions.map((item) => item.modulo), initialModule, 'geef'])].sort();
  const moduleFromSavedPermissions = getPermissionSelectorModule(initialModule, initialPermissionIds, permissions);
  const hasLegacyCrossModulePermissions = moduleFromSavedPermissions === 'geef' && initialModule !== 'geef';
  const [module, setModule] = useState(moduleFromSavedPermissions);
  const [selected, setSelected] = useState(() => new Set(initialPermissionIds));
  const groups = new Map<string, Permission[]>();

  for (const permission of permissions) {
    groups.set(permission.modulo, [...(groups.get(permission.modulo) ?? []), permission]);
  }

  function changeModule(nextModule: string) {
    setModule(nextModule);
    if (nextModule !== 'geef') setSelected((current) => filterPermissionIdsForModule(current, nextModule, permissions));
  }

  return (
    <>
      <label className="profile-form-field">
        <span>Módulo</span>
        <select name="modulo" value={module} onChange={(event) => changeModule(event.target.value)} className="profile-form-input">
          {modules.map((item) => <option key={item} value={item}>{item === 'geef' ? 'GEEF · multimódulo' : item}</option>)}
        </select>
      </label>
      <fieldset className="profile-form-fieldset">
        <legend>Permissões</legend>
        {hasLegacyCrossModulePermissions ? <p className="text-sm-muted">Este papel já reúne permissões de módulos diferentes. Ele foi aberto como papel GEEF multimódulo para preservar as permissões existentes.</p> : null}
        {[...groups.entries()]
          .filter(([group]) => module === 'geef' || module === group)
          .map(([group, items]) => (
          <div key={group} className="area-section">
            <h3>{group}</h3>
            <div className="tag-list">{items.map((permission) => (
              <label key={permission.id} className="tag tag-check">
                <input
                  type="checkbox"
                  name="permission_ids"
                  value={permission.id}
                  checked={selected.has(permission.id)}
                  onChange={(event) => setSelected((current) => {
                    const next = new Set(current);
                    if (event.target.checked) next.add(permission.id);
                    else next.delete(permission.id);
                    return next;
                  })}
                />
                <span>{permission.nome}</span>
              </label>
            ))}</div>
          </div>
        ))}
        <p className="text-sm-muted">Ao selecionar um único módulo, permissões de outras áreas são removidas da seleção.</p>
      </fieldset>
    </>
  );
}
