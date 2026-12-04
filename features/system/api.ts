import { ApiError, fetcher } from '@/lib/fetcher'

// ==================== 类型 ====================

/** 前端页面标识，与路由路径去掉前导 `/` 一致 */
export type PageId =
  | 'chat'
  | 'ai-search'
  | 'search'
  | 'articles'
  | 'database'
  | 'knowledge'
  | 'mail'
  | 'demo'
  | 'knowledge-prototype'
  | 'admin'

export interface PagePermission {
  visible: boolean
  controls: Record<string, boolean>
}

export interface MyPermissions {
  is_admin: boolean
  pages: Record<string, PagePermission>
}

export interface CatalogControl {
  key: string
  label: string
  granted_by_default: boolean
}

export interface CatalogPage {
  key: string
  label: string
  granted_by_default: boolean
  admin_only: boolean
  controls?: Record<string, CatalogControl>
}

export type PermissionCatalog = Record<string, CatalogPage>

export type PermissionMode = 'default' | 'custom' | 'administrator'

export interface UserPermissions {
  mode: PermissionMode
  permission_keys: string[]
}

export interface SystemUser {
  user_code: string
  user_name: string
  del_flag: boolean
}

export interface RegisterUserPayload {
  user_code: string
  user_name: string
  password: string
  email?: string
  phone?: string
}

export interface RegisteredUser extends SystemUser {
  email: string | null
  phone: string | null
}

// ==================== 接口 ====================

/** 当前登录用户的生效权限 */
export async function getMyPermissions(): Promise<MyPermissions> {
  return fetcher('/system/users/me/permissions', { method: 'GET' })
}

/** 只读权限目录（管理员） */
export async function getPermissionCatalog(): Promise<PermissionCatalog> {
  return fetcher('/system/permission-catalog', { method: 'GET' })
}

/** 读取指定用户的授权（管理员） */
export async function getUserPermissions(userCode: string): Promise<UserPermissions> {
  return fetcher(
    `/system/user-permissions?user_code=${encodeURIComponent(userCode)}`,
    { method: 'GET' }
  )
}

/** 全量替换指定用户的授权（管理员） */
export async function updateUserPermissions(
  userCode: string,
  permissionKeys: string[]
): Promise<UserPermissions> {
  return fetcher(
    `/system/user-permissions?user_code=${encodeURIComponent(userCode)}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ permission_keys: permissionKeys }),
    }
  )
}

/** 人员列表（按 user_code 升序，包含停用账号） */
export async function getSystemUsers(): Promise<SystemUser[]> {
  return fetcher('/system/users', { method: 'GET' })
}

/** 注册新用户 */
export async function registerUser(payload: RegisterUserPayload): Promise<RegisteredUser> {
  return fetcher('/system/users/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

// ==================== 工具 ====================

/** 从 ApiError 中提取后端 detail，便于直接展示给用户 */
export function getApiErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    const data = error.data as { detail?: unknown } | string | undefined
    const detail = typeof data === 'object' && data ? data.detail : data
    if (typeof detail === 'string' && detail) return detail
    // FastAPI 422 校验错误：detail 为数组
    if (Array.isArray(detail) && detail.length > 0) {
      return detail
        .map((item) =>
          item && typeof item === 'object' && 'msg' in item ? String(item.msg) : String(item)
        )
        .join('；')
    }
    switch (error.status) {
      case 401:
        return '登录已失效，请重新登录'
      case 403:
        return '没有权限执行此操作'
      case 404:
        return '未找到目标用户'
      case 409:
        return '内置管理员的权限不可修改'
      case 422:
        return '提交的数据不符合要求'
    }
  }
  return fallback
}
