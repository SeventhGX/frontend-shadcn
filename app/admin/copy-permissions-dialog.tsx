"use client"

import * as React from "react"
import { Search } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import {
  getApiErrorMessage,
  updateUserPermissions,
  type SystemUser,
} from "@/features/system/api"
import { matchUser } from "./user-list-panel"

interface CopyFailure {
  user: SystemUser
  message: string
}

interface CopyPermissionsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  source: SystemUser
  /** 源用户已保存的可分配权限键 */
  sourceKeys: string[]
  /** 键 -> 中文名称，用于展示复制内容 */
  keyLabels: Map<string, string>
  users: SystemUser[]
}

export function CopyPermissionsDialog({
  open,
  onOpenChange,
  source,
  sourceKeys,
  keyLabels,
  users,
}: CopyPermissionsDialogProps) {
  const [query, setQuery] = React.useState("")
  const [selected, setSelected] = React.useState<Set<string>>(new Set())
  const [running, setRunning] = React.useState(false)
  const [failures, setFailures] = React.useState<CopyFailure[]>([])

  const candidates = users.filter((user) => user.user_code !== source.user_code)
  const filtered = candidates.filter((user) => matchUser(user, query))
  const selectedCount = candidates.filter((user) => selected.has(user.user_code)).length
  const allFilteredSelected =
    filtered.length > 0 && filtered.every((user) => selected.has(user.user_code))

  const handleOpenChange = (next: boolean) => {
    if (running) return
    if (!next) {
      setQuery("")
      setSelected(new Set())
      setFailures([])
    }
    onOpenChange(next)
  }

  const toggleUser = (userCode: string, checked: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (checked) next.add(userCode)
      else next.delete(userCode)
      return next
    })
  }

  const toggleAllFiltered = (checked: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev)
      for (const user of filtered) {
        if (checked) next.add(user.user_code)
        else next.delete(user.user_code)
      }
      return next
    })
  }

  const handleCopy = async () => {
    const targets = candidates.filter((user) => selected.has(user.user_code))
    if (targets.length === 0) return

    setRunning(true)
    setFailures([])
    const results = await Promise.allSettled(
      targets.map((user) => updateUserPermissions(user.user_code, sourceKeys))
    )
    const nextFailures: CopyFailure[] = []
    results.forEach((result, index) => {
      if (result.status === "rejected") {
        nextFailures.push({
          user: targets[index],
          message: getApiErrorMessage(result.reason, "保存失败"),
        })
      }
    })
    const succeeded = targets.length - nextFailures.length
    setRunning(false)

    if (nextFailures.length === 0) {
      toast.success(`已将权限复制给 ${succeeded} 个用户`)
      handleOpenChange(false)
      return
    }
    if (succeeded > 0) {
      toast.warning(`已复制给 ${succeeded} 个用户，${nextFailures.length} 个失败`)
    } else {
      toast.error("权限复制失败")
    }
    // 仅保留失败的用户，便于修正后重试
    setSelected(new Set(nextFailures.map((item) => item.user.user_code)))
    setFailures(nextFailures)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>复制权限</DialogTitle>
          <DialogDescription>
            将 {source.user_name}（{source.user_code}）已保存的权限覆盖到选中的用户，目标用户原有授权会被全量替换。
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-md border bg-muted/40 p-3">
          <div className="mb-2 text-xs text-muted-foreground">
            将复制以下 {sourceKeys.length} 项权限
          </div>
          {sourceKeys.length === 0 ? (
            <p className="text-sm text-muted-foreground">（空权限：目标用户将无法访问任何已接入的功能）</p>
          ) : (
            <div className="flex max-h-24 flex-wrap gap-1 overflow-auto">
              {sourceKeys.map((key) => (
                <Badge key={key} variant="outline" className="font-normal">
                  {keyLabels.get(key) ?? key}
                </Badge>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索编号或用户名…"
              aria-label="搜索目标用户"
              className="pl-9"
              disabled={running}
            />
          </div>
          <label className="flex shrink-0 items-center gap-2 text-sm">
            <Checkbox
              checked={allFilteredSelected}
              onCheckedChange={(checked) => toggleAllFiltered(checked === true)}
              disabled={running || filtered.length === 0}
            />
            全选
          </label>
        </div>

        <div className="max-h-64 overflow-auto rounded-md border">
          {filtered.length === 0 ? (
            <p className="p-4 text-center text-sm text-muted-foreground">没有可选的用户</p>
          ) : (
            <ul className="divide-y">
              {filtered.map((user) => {
                const failure = failures.find((item) => item.user.user_code === user.user_code)
                return (
                  <li key={user.user_code}>
                    <label className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-muted/60">
                      <Checkbox
                        checked={selected.has(user.user_code)}
                        onCheckedChange={(checked) => toggleUser(user.user_code, checked === true)}
                        disabled={running}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm">
                          {user.user_name || "（未命名）"}
                          <span className="ml-2 font-mono text-xs text-muted-foreground">
                            {user.user_code || "（空编号）"}
                          </span>
                        </div>
                        {failure && (
                          <div className="truncate text-xs text-destructive">{failure.message}</div>
                        )}
                      </div>
                      {user.del_flag && <Badge variant="outline">已停用</Badge>}
                    </label>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <DialogFooter className="items-center sm:justify-between">
          <span className="text-sm text-muted-foreground">已选 {selectedCount} 人</span>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => handleOpenChange(false)} disabled={running}>
              取消
            </Button>
            <Button onClick={handleCopy} disabled={running || selectedCount === 0}>
              {running ? "复制中..." : "确认复制"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
