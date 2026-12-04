"use client"

import * as React from "react"
import { ShieldCheck } from "lucide-react"
import { toast } from "sonner"

import { useAuth } from "@/app/providers"
import { Button } from "@/components/ui/button"
import {
  getApiErrorMessage,
  getPermissionCatalog,
  getSystemUsers,
  type PermissionCatalog,
  type SystemUser,
} from "@/features/system/api"
import { PermissionEditor } from "./permission-editor"
import { RegisterUserDialog } from "./register-user-dialog"
import { UserListPanel } from "./user-list-panel"

export default function AdminPage() {
  const { user: currentUser } = useAuth()
  const [catalog, setCatalog] = React.useState<PermissionCatalog | null>(null)
  const [catalogError, setCatalogError] = React.useState<string | null>(null)
  const [users, setUsers] = React.useState<SystemUser[]>([])
  const [usersLoading, setUsersLoading] = React.useState(true)
  const [selectedCode, setSelectedCode] = React.useState<string | null>(null)
  const [registerOpen, setRegisterOpen] = React.useState(false)
  const dirtyRef = React.useRef(false)

  const fetchCatalog = React.useCallback(async () => {
    setCatalogError(null)
    try {
      setCatalog(await getPermissionCatalog())
    } catch (error) {
      console.error(error)
      setCatalogError(getApiErrorMessage(error, "获取权限目录失败"))
    }
  }, [])

  const fetchUsers = React.useCallback(async () => {
    setUsersLoading(true)
    try {
      const list = await getSystemUsers()
      setUsers(Array.isArray(list) ? list : [])
    } catch (error) {
      console.error(error)
      toast.error(getApiErrorMessage(error, "获取用户列表失败"))
    } finally {
      setUsersLoading(false)
    }
  }, [])

  React.useEffect(() => {
    fetchCatalog()
    fetchUsers()
  }, [fetchCatalog, fetchUsers])

  const handleDirtyChange = React.useCallback((dirty: boolean) => {
    dirtyRef.current = dirty
  }, [])

  const selectUser = (userCode: string) => {
    if (userCode === selectedCode) return
    if (dirtyRef.current && !window.confirm("当前用户的权限修改尚未保存，确定切换吗？")) {
      return
    }
    dirtyRef.current = false
    setSelectedCode(userCode)
  }

  const selectedUser = users.find((user) => user.user_code === selectedCode) ?? null

  const renderEditor = () => {
    if (catalogError) {
      return (
        <div className="flex h-full flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
          <p>{catalogError}</p>
          <Button size="sm" variant="outline" onClick={fetchCatalog}>
            重试
          </Button>
        </div>
      )
    }
    if (!catalog) {
      return (
        <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
          正在加载权限目录...
        </div>
      )
    }
    if (!selectedUser) {
      return (
        <div className="flex h-full flex-col items-center justify-center gap-2 text-sm text-muted-foreground">
          <ShieldCheck className="size-8 opacity-40" />
          从左侧选择用户以查看和修改其功能权限
        </div>
      )
    }
    return (
      <PermissionEditor
        key={selectedUser.user_code}
        catalog={catalog}
        user={selectedUser}
        users={users}
        onDirtyChange={handleDirtyChange}
      />
    )
  }

  return (
    <div className="flex h-full gap-4 p-4">
      <aside className="flex w-80 shrink-0 flex-col rounded-lg border p-4">
        <UserListPanel
          users={users}
          loading={usersLoading}
          selectedCode={selectedCode}
          currentUserCode={currentUser?.user_code}
          onSelect={selectUser}
          onRefresh={fetchUsers}
          onCreate={() => setRegisterOpen(true)}
        />
      </aside>

      <section className="min-w-0 flex-1 rounded-lg border p-4">{renderEditor()}</section>

      <RegisterUserDialog
        open={registerOpen}
        onOpenChange={setRegisterOpen}
        onCreated={async (created) => {
          await fetchUsers()
          selectUser(created.user_code)
        }}
      />
    </div>
  )
}
