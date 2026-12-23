import Link from 'next/link';
import { redirect } from 'next/navigation';
import { buildFlashNoticeUrl } from '@/lib/notificacoes/flash-notice';
import { createRbacRole, deleteRbacRole, getRbacRoleManagement, updateRbacRole } from '../actions';

export const metadata = { title: 'Papéis e permissões - Admin GEEF' };

type Permission = { id: string; permission_key: string; nome: string; modulo: string };
type Role = { id: string; role_key: string; nome: string; modulo: string; descricao: string | null; sistema: boolean };

const permissionGroups = (permissions: Permission[]) => {
  const groups = new Map<string, Permission[]>();
  for (const permission of permissions) groups.set(permission.modulo, [...(groups.get(permission.modulo) ?? []), permission]);
  return [...groups.entries()];
};

export default async function RbacRolesPage() {
  const { roles, permissions, rolePermissions, assignmentCounts } = await getRbacRoleManagement();
  const permissionGroupsList = permissionGroups(permissions as Permission[]);
  const permissionIdsByRole = new Map<string, Set<string>>();
  for (const relation of rolePermissions as Array<{ role_id: string; permission_id: string }>) {
    const ids = permissionIdsByRole.get(relation.role_id) ?? new Set<string>();
    ids.add(relation.permission_id);
    permissionIdsByRole.set(relation.role_id, ids);
  }

  async function createRole(formData: FormData) {
    'use server';
    const result = await createRbacRole(formData);
    redirect(buildFlashNoticeUrl('/admin/usuarios/papeis', result.success
      ? { variant: 'success', message: 'Papel personalizado criado.' }
      : { variant: 'error', message: 'Não foi possível criar o papel. Confira os campos e permissões.' }));
  }

  async function saveRole(roleId: string, formData: FormData) {
    'use server';
    const result = await updateRbacRole(roleId, formData);
    redirect(buildFlashNoticeUrl('/admin/usuarios/papeis', result.success
      ? { variant: 'success', message: 'Papel e permissões atualizados.' }
      : { variant: 'error', message: 'Não foi possível atualizar o papel.' }));
  }

  async function removeRole(roleId: string, _formData: FormData) {
    'use server';
    const result = await deleteRbacRole(roleId);
    redirect(buildFlashNoticeUrl('/admin/usuarios/papeis', result.success
      ? { variant: 'success', message: 'Papel removido.' }
      : { variant: 'error', message: 'Remova o papel dos usuários antes de excluí-lo.' }));
  }

  return (
    <div className="area-page">
      <div className="admin-page-header">
        <div>
          <span className="admin-dashboard-kicker">Administração</span>
          <h1 className="admin-page-title">Papéis e permissões</h1>
          <p className="admin-page-subtitle">Crie papéis próprios. Papéis de uma área aceitam permissões do mesmo módulo; use <code>geef</code> para reunir permissões de mais de uma área. Papéis de sistema ficam protegidos.</p>
        </div>
        <Link href="/admin/usuarios" className="profile-form-btn profile-form-btn-secondary">Voltar a usuários</Link>
      </div>

      <section className="area-section">
        <div className="area-section-title"><h2>Novo papel</h2><p>As permissões são escolhidas do catálogo cadastrado. O banco valida o módulo do papel ao salvar.</p></div>
        <form action={createRole} className="admin-form">
          <div className="profile-form-grid">
            <label className="profile-form-field"><span>Nome</span><input name="nome" required minLength={2} maxLength={120} className="profile-form-input" /></label>
            <label className="profile-form-field"><span>Módulo</span><input name="modulo" required pattern="[a-z][a-z0-9_-]{0,63}" maxLength={64} placeholder="biblioteca" className="profile-form-input" /></label>
            <label className="profile-form-field profile-form-field-wide"><span>Descrição</span><textarea name="descricao" maxLength={500} rows={2} className="profile-form-input" /></label>
          </div>
          <fieldset className="profile-form-fieldset">
            <legend>Permissões</legend>
            {permissionGroupsList.map(([module, items]) => (
              <div key={module} className="area-section">
                <h3>{module}</h3>
                <div className="tag-list">{items.map((permission) => (
                  <label key={permission.id} className="tag tag-check">
                    <input type="checkbox" name="permission_ids" value={permission.id} />
                    <span>{permission.nome}</span>
                  </label>
                ))}</div>
              </div>
            ))}
          </fieldset>
          <button type="submit" className="profile-form-btn profile-form-btn-primary">Criar papel</button>
        </form>
      </section>

      <section className="area-section">
        <div className="area-section-title"><h2>Papéis cadastrados</h2><p>Um papel atribuído precisa ser removido dos usuários antes de sua exclusão.</p></div>
        {roles.length === 0 ? <p className="area-empty">Nenhum papel ativo cadastrado.</p> : (roles as Role[]).map((role) => {
          const selected = permissionIdsByRole.get(role.id) ?? new Set<string>();
          const assignedCount = assignmentCounts[role.id] ?? 0;
          return (
            <article key={role.id} className="table-surface area-section">
              <div className="area-section-title">
                <h3>{role.nome}</h3>
                <p>{role.role_key} · módulo {role.modulo} · {assignedCount} usuário(s){role.sistema ? ' · papel de sistema' : ''}</p>
              </div>
              {role.sistema ? <p className="text-sm-muted">Este papel é mantido pelo sistema e não pode ser alterado ou removido.</p> : (
                <form action={saveRole.bind(null, role.id)} className="admin-form">
                  <div className="profile-form-grid">
                    <label className="profile-form-field"><span>Nome</span><input name="nome" required minLength={2} maxLength={120} defaultValue={role.nome} className="profile-form-input" /></label>
                    <label className="profile-form-field"><span>Módulo</span><input name="modulo" required pattern="[a-z][a-z0-9_-]{0,63}" maxLength={64} defaultValue={role.modulo} className="profile-form-input" /></label>
                    <label className="profile-form-field profile-form-field-wide"><span>Descrição</span><textarea name="descricao" maxLength={500} rows={2} defaultValue={role.descricao ?? ''} className="profile-form-input" /></label>
                  </div>
                  {permissionGroupsList.map(([module, items]) => (
                    <div key={module} className="area-section">
                      <h4>{module}</h4>
                      <div className="tag-list">{items.map((permission) => (
                        <label key={permission.id} className="tag tag-check">
                          <input type="checkbox" name="permission_ids" value={permission.id} defaultChecked={selected.has(permission.id)} />
                          <span>{permission.nome}</span>
                        </label>
                      ))}</div>
                    </div>
                  ))}
                  <div className="area-panel-grid">
                    <button type="submit" className="profile-form-btn profile-form-btn-primary">Salvar papel</button>
                    {assignedCount === 0 ? <button type="submit" formAction={removeRole.bind(null, role.id)} className="profile-form-btn profile-form-btn-secondary">Excluir papel sem usuários</button> : null}
                  </div>
                </form>
              )}
            </article>
          );
        })}
      </section>
    </div>
  );
}
