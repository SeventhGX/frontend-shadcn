import type { CatalogControl, CatalogPage, PermissionCatalog } from "@/features/system/api"

export interface CatalogPageEntry {
  id: string
  page: CatalogPage
  controls: { id: string; control: CatalogControl }[]
}

/** 目录按后端顺序展开为数组，便于渲染 */
export function getCatalogEntries(catalog: PermissionCatalog): CatalogPageEntry[] {
  return Object.entries(catalog).map(([id, page]) => ({
    id,
    page,
    controls: Object.entries(page.controls ?? {}).map(([controlId, control]) => ({
      id: controlId,
      control,
    })),
  }))
}

/** 普通用户可分配的权限键（排除管理员专属页面） */
export function getAssignableKeys(catalog: PermissionCatalog): Set<string> {
  const keys = new Set<string>()
  for (const entry of getCatalogEntries(catalog)) {
    if (entry.page.admin_only) continue
    keys.add(entry.page.key)
    for (const { control } of entry.controls) keys.add(control.key)
  }
  return keys
}

/** 目录中的默认授权（未自定义用户的权限） */
export function getDefaultKeys(catalog: PermissionCatalog): Set<string> {
  const keys = new Set<string>()
  for (const entry of getCatalogEntries(catalog)) {
    if (entry.page.admin_only || !entry.page.granted_by_default) continue
    keys.add(entry.page.key)
    for (const { control } of entry.controls) {
      if (control.granted_by_default) keys.add(control.key)
    }
  }
  return keys
}

/**
 * 只保留可分配的键，并按目录顺序输出，保证提交内容稳定；
 * 页面未授权时其控件不会生效，一并丢弃
 */
export function toAssignableKeyList(
  keys: Iterable<string>,
  catalog: PermissionCatalog
): string[] {
  const wanted = new Set(keys)
  const result: string[] = []
  for (const entry of getCatalogEntries(catalog)) {
    if (entry.page.admin_only || !wanted.has(entry.page.key)) continue
    result.push(entry.page.key)
    for (const { control } of entry.controls) {
      if (wanted.has(control.key)) result.push(control.key)
    }
  }
  return result
}

export function isSameKeySet(a: Set<string>, b: Set<string>): boolean {
  if (a.size !== b.size) return false
  for (const key of a) if (!b.has(key)) return false
  return true
}
