"use client"

import * as React from "react"
import { RefreshCw, Search, UserPlus } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import type { SystemUser } from "@/features/system/api"

interface UserListPanelProps {
  users: SystemUser[]
  loading: boolean
  selectedCode: string | null
  currentUserCode?: string
  onSelect: (userCode: string) => void
  onRefresh: () => void
  onCreate: () => void
}

export function matchUser(user: SystemUser, query: string) {
  const q = query.trim().toLowerCase()
  if (!q) return true
  return (
    user.user_code.toLowerCase().includes(q) ||
    user.user_name.toLowerCase().includes(q)
  )
}

export function UserListPanel({
  users,
  loading,
  selectedCode,
  currentUserCode,
  onSelect,
  onRefresh,
  onCreate,
}: UserListPanelProps) {
  const [query, setQuery] = React.useState("")
  const filtered = users.filter((user) => matchUser(user, query))

  return (
    <div className="flex h-full flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">
          用户列表
          <span className="ml-2 text-sm font-normal text-muted-foreground">
            {users.length}
          </span>
        </h2>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            onClick={onRefresh}
            disabled={loading}
            aria-label="刷新用户列表"
          >
            <RefreshCw size={16} className={cn(loading && "animate-spin")} />
          </Button>
          <Button size="sm" onClick={onCreate}>
            <UserPlus size={16} />
            新增用户
          </Button>
        </div>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="搜索编号或用户名…"
          aria-label="搜索用户"
          className="pl-9"
        />
      </div>

      <div className="min-h-0 flex-1 overflow-auto rounded-md border">
        {loading && users.length === 0 ? (
          <p className="p-4 text-center text-sm text-muted-foreground">加载中...</p>
        ) : filtered.length === 0 ? (
          <p className="p-4 text-center text-sm text-muted-foreground">
            {users.length === 0 ? "暂无用户" : "没有匹配的用户"}
          </p>
        ) : (
          <ul className="divide-y">
            {filtered.map((user) => {
              const selected = user.user_code === selectedCode
              return (
                <li key={user.user_code}>
                  <button
                    type="button"
                    onClick={() => onSelect(user.user_code)}
                    aria-pressed={selected}
                    className={cn(
                      "flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition-colors",
                      selected ? "bg-accent" : "hover:bg-muted/60"
                    )}
                  >
                    <div className="min-w-0">
                      <div
                        className={cn(
                          "truncate text-sm font-medium",
                          user.del_flag && "text-muted-foreground line-through"
                        )}
                      >
                        {user.user_name || "（未命名）"}
                      </div>
                      <div className="truncate font-mono text-xs text-muted-foreground">
                        {user.user_code || "（空编号）"}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {user.user_code === currentUserCode && (
                        <Badge variant="secondary">我</Badge>
                      )}
                      {user.del_flag && <Badge variant="outline">已停用</Badge>}
                    </div>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
