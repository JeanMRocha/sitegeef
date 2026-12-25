export type RbacPermissionModule = { id: string; modulo: string };

export function getPermissionSelectorModule(
  initialModule: string,
  selectedPermissionIds: string[],
  permissions: RbacPermissionModule[],
) {
  if (initialModule === 'geef') return initialModule;
  const permissionModules = new Map(permissions.map((permission) => [permission.id, permission.modulo]));
  return selectedPermissionIds.some((id) => {
    const permissionModule = permissionModules.get(id);
    return permissionModule !== undefined && permissionModule !== initialModule;
  }) ? 'geef' : initialModule;
}

export function filterPermissionIdsForModule(
  selectedPermissionIds: Set<string>,
  module: string,
  permissions: RbacPermissionModule[],
) {
  if (module === 'geef') return selectedPermissionIds;
  const permissionModules = new Map(permissions.map((permission) => [permission.id, permission.modulo]));
  return new Set([...selectedPermissionIds].filter((id) => permissionModules.get(id) === module));
}
