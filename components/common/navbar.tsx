"use client"

import Link from "next/link"
import { useAuth, usePermissions } from "@/app/providers"
import { Button } from "@/components/ui/button"
import { BookOpen, Home, LogOut, Pencil, ShieldCheck, User } from "lucide-react"
import { usePathname } from "next/navigation"
import { canEditDocs } from "@/lib/auth"

/**
 * 全局顶部导航栏
 * 包含回到首页和用户登录/注销功能
 */
export function Navbar() {
  const { user, isAuthenticated, logout } = useAuth()
  const { canView } = usePermissions()
  const pathname = usePathname()

  const handleLogout = async () => {
    try {
      await logout()
    } catch (error) {
      console.error('Logout failed:', error)
    }
  }

  return (
    <nav className="w-full border-b bg-background/95 backdrop-blur supports-backdrop-filter:bg-background/60">
      <div className="flex h-10 items-center px-4 gap-4">
        {/* 左侧：回到首页 */}
        <Link href="/">
          <Button variant="boldtitle" size="sm" className="gap-2">
            <Home size={16} />
            首页
          </Button>
        </Link>

        {/* 教程入口：每次新开标签页，携带来源路由供文档页匹配对应文档 */}
        <Link
          href={
            pathname.startsWith("/docs")
              ? "/docs"
              : `/docs?from=${encodeURIComponent(pathname)}`
          }
          target="_blank"
          rel="noopener noreferrer"
        >
          <Button variant="title" size="sm" className="gap-2">
            <BookOpen size={16} />
            教程
          </Button>
        </Link>

        {/* 右侧：用户信息和登录/注销 */}
        <div className="ml-auto flex items-center gap-2">
          {isAuthenticated && user ? (
            <>
              {canView("admin") && (
                <Link href="/admin">
                  <Button variant="title" size="sm" className="gap-2">
                    <ShieldCheck size={16} />
                    管理后台
                  </Button>
                </Link>
              )}
              {canEditDocs(user) && (
                <Link href="/docs-edit" target="_blank">
                  <Button variant="title" size="sm" className="gap-2">
                    <Pencil size={16} />
                    教程编辑
                  </Button>
                </Link>
              )}
              <div className="flex items-center gap-2 px-3 py-1 rounded-md">
                <User size={14} />
                <span className="text-sm font-medium">{user.user_code + ' ' + user.user_name}</span>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={handleLogout}
                className="gap-2"
              >
                <LogOut size={16} />
                退出
              </Button>
            </>
          ) : (
            <Link href="/login">
              {pathname.startsWith("/login") ? null : (
                <Button variant="default" size="sm" className="gap-2">
                  <User size={16} />
                  登录
                </Button>
              )}
            </Link>
          )}
        </div>
      </div>
    </nav>
  )
}
