"use client"

import * as React from "react"
import { Copy, ListRestart, Lock, RotateCcw, Save } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { cn } from "@/lib/utils"
import {
  getApiErrorMessage,
  getUserPermissions,
  updateUserPermissions,
  type PermissionCatalog,
  type SystemUser,
  type UserPermissions,
} from "@/features/system/api"
import { CopyPermissionsDialog } from "./copy-permissions-dialog"
import {
  getCatalogEntries,
  getDefaultKeys,
  isSameKeySet,
  toAssignableKeyList,
} from "./permission-utils"

const modeMeta: Record<UserPermissions["mode"], { label: string; hint: string }> = {
  default: {
    label: "默认权限",
    hint: "尚未单独配置，使用目录中的默认授权；保存后将转为自定义授权，不再自动继承新的默认项。",
  },
  custom: {
    label: "自定义权限",
    hint: "管理员已保存的授权，全部取消勾选并保存表示显式清空。",
  },
  administrator: {
    label: "内置管理员",
    hint: "内置管理员拥有全部权限，不可编辑。",
  },
}

interface PermissionEditorProps {
  catalog: PermissionCatalog
  user: SystemUser
  users: SystemUser[]
  /** 未保存的修改状态变化时通知父组件，用于切换用户前提示 */
  onDirtyChange?: (dirty: boolean) => void
}

export function PermissionEditor({ catalog, user, users, onDirtyChange }: PermissionEditorProps) {
  const [loading, setLoading] = React.useState(true)
  const [loadError, setLoadError] = React.useState<string | null>(null)
  const [saved, setSaved] = React.useState<UserPermissions | null>(null)
  const [draft, setDraft] = React.useState<Set<string>>(new Set())
  const [saving, setSaving] = React.useState(false)
  const [copyOpen, setCopyOpen] = React.useState(false)

  const entries = React.useMemo(() => getCatalogEntries(catalog), [catalog])
  const savedKeys = React.useMemo(
    () => new Set(saved ? toAssignableKeyList(saved.permission_keys, catalog) : []),
    [saved, catalog]
  )
  const keyLabels = React.useMemo(() => {
    const labels = new Map<string, string>()
    for (const entry of entries) {
      labels.set(entry.page.key, entry.page.label)
      for (const { control } of entry.controls) {
        labels.set(control.key, `${entry.page.label} · ${control.label}`)
      }
    }
    return labels
  }, [entries])

  const isAdministrator = saved?.mode === "administrator"
  const editable = !!saved && !isAdministrator && !saving
  const normalizedDraft = React.useMemo(
    () => new Set(toAssignableKeyList(draft, catalog)),
    [draft, catalog]
  )
  const dirty = !!saved && !isAdministrator && !isSameKeySet(normalizedDraft, savedKeys)

  React.useEffect(() => {
    onDirtyChange?.(dirty)
  }, [dirty, onDirtyChange])

  const load = React.useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const res = await getUserPermissions(user.user_code)
      setSaved(res)
      setDraft(new Set(res.permission_keys))
    } catch (error) {
      console.error(error)
      setLoadError(getApiErrorMessage(error, "获取用户权限失败"))
    } finally {
      setLoading(false)
    }
  }, [user.user_code])

  React.useEffect(() => {
    load()
  }, [load])

  const togglePage = (pageKey: string, controlKeys: string[], checked: boolean) => {
    setDraft((prev) => {
      const next = new Set(prev)
      if (checked) {
        next.add(pageKey)
      } else {
        // 页面关闭时控件不会生效，一并取消
        next.delete(pageKey)
        for (const key of controlKeys) next.delete(key)
      }
      return next
    })
  }

  const toggleControl = (controlKey: string, checked: boolean) => {
    setDraft((prev) => {
      const next = new Set(prev)
      if (checked) next.add(controlKey)
      else next.delete(controlKey)
      return next
    })
  }

  const handleSave = async () => {
    if (!saved) return
    setSaving(true)
    try {
      const res = await updateUserPermissions(
        user.user_code,
        toAssignableKeyList(draft, catalog)
      )
      setSaved(res)
      setDraft(new Set(res.permission_keys))
      toast.success(`已保存 ${user.user_name} 的权限`)
    } catch (error) {
      console.error(error)
      toast.error(getApiErrorMessage(error, "保存权限失败"))
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
        正在加载权限...
      </div>
    )
  }

  if (loadError || !saved) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
        <p>{loadError ?? "获取用户权限失败"}</p>
        <Button size="sm" variant="outline" onClick={load}>
          重试
        </Button>
      </div>
    )
  }

  const mode = modeMeta[saved.mode]

  return (
    <div className="flex h-full flex-col gap-3">
      {/* 头部：用户信息与操作 */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-lg font-semibold">{user.user_name || "（未命名）"}</h2>
            <span className="font-mono text-sm text-muted-foreground">
              {user.user_code || "（空编号）"}
            </span>
            <Badge variant={saved.mode === "custom" ? "default" : "secondary"}>{mode.label}</Badge>
            {user.del_flag && <Badge variant="outline">已停用</Badge>}
            {dirty && <Badge variant="destructive">未保存</Badge>}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">{mode.hint}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCopyOpen(true)}
            title={dirty ? "复制的是已保存的权限，当前未保存的修改不会被复制" : undefined}
          >
            <Copy size={16} />
            复制给其他用户
          </Button>
          {!isAdministrator && (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setDraft(getDefaultKeys(catalog))}
                disabled={!editable}
              >
                <ListRestart size={16} />
                按默认勾选
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setDraft(new Set(saved.permission_keys))}
                disabled={!editable || !dirty}
              >
                <RotateCcw size={16} />
                撤销修改
              </Button>
              <Button size="sm" onClick={handleSave} disabled={!editable || !dirty}>
                <Save size={16} />
                {saving ? "保存中..." : "保存"}
              </Button>
            </>
          )}
        </div>
      </div>

      {/* 权限目录 */}
      <div className="min-h-0 flex-1 overflow-auto rounded-md border">
        <ul className="divide-y">
          {entries.map(({ id, page, controls }) => {
            const readOnly = page.admin_only || isAdministrator
            const pageChecked = isAdministrator
              ? true
              : page.admin_only
                ? false
                : draft.has(page.key)
            const controlKeys = controls.map(({ control }) => control.key)
            return (
              <li key={id} className="px-4 py-3">
                <label
                  className={cn(
                    "flex items-center gap-3",
                    readOnly || !editable ? "cursor-default" : "cursor-pointer"
                  )}
                >
                  <Checkbox
                    checked={pageChecked}
                    onCheckedChange={(checked) =>
                      togglePage(page.key, controlKeys, checked === true)
                    }
                    disabled={readOnly || !editable}
                  />
                  <span className="text-sm font-medium">{page.label}</span>
                  <span className="font-mono text-xs text-muted-foreground">/{id}</span>
                  {page.admin_only && (
                    <Badge variant="outline" className="gap-1 font-normal">
                      <Lock size={12} />
                      管理员专属
                    </Badge>
                  )}
                  {!page.admin_only && page.granted_by_default && (
                    <Badge variant="outline" className="font-normal text-muted-foreground">
                      默认开放
                    </Badge>
                  )}
                </label>

                {controls.length > 0 && (
                  <div className="mt-2 ml-7 flex flex-wrap gap-x-6 gap-y-2">
                    {controls.map(({ id: controlId, control }) => {
                      const controlDisabled = readOnly || !editable || !pageChecked
                      return (
                        <label
                          key={controlId}
                          className={cn(
                            "flex items-center gap-2 text-sm",
                            controlDisabled ? "cursor-default text-muted-foreground" : "cursor-pointer"
                          )}
                        >
                          <Checkbox
                            checked={isAdministrator || (pageChecked && draft.has(control.key))}
                            onCheckedChange={(checked) =>
                              toggleControl(control.key, checked === true)
                            }
                            disabled={controlDisabled}
                          />
                          {control.label}
                          {control.granted_by_default && !page.admin_only && (
                            <span className="text-xs text-muted-foreground">（默认开放）</span>
                          )}
                        </label>
                      )
                    })}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </div>

      <CopyPermissionsDialog
        open={copyOpen}
        onOpenChange={setCopyOpen}
        source={user}
        sourceKeys={[...savedKeys]}
        keyLabels={keyLabels}
        users={users}
      />
    </div>
  )
}
