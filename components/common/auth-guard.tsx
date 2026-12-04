"use client"

import { useEffect } from "react"
import Link from "next/link"
import { useRouter, usePathname } from "next/navigation"
import { ShieldX } from "lucide-react"
import { useAuth, usePermissions } from "@/app/providers"
import { Button } from "@/components/ui/button"
import type { PageId } from "@/features/system/api"

function LoadingState() {
  return (
    <div className="flex h-screen w-screen items-center justify-center">
      <div className="text-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-2"></div>
        <p className="text-sm text-muted-foreground">加载中...</p>
      </div>
    </div>
  )
}

/**
 * 路由保护组件
 * 用于保护需要认证的页面，未登录时自动跳转到登录页；
 * 传入 page 时还会校验该页面的功能权限，无权限时拦截页面内容（含直接输入地址访问）
 */
export function AuthGuard({
  children,
  page,
}: {
  children: React.ReactNode
  page?: PageId
}) {
  const { isAuthenticated, isLoading } = useAuth()
  const permission = usePermissions()
  const router = useRouter()
  const pathname = usePathname()

  useEffect(() => {
    // 等待认证状态加载完成
    if (isLoading) return

    // 如果未登录且不在登录页，跳转到登录页
    // pathname 不含查询字符串（如分享链接的 ?code=xxx），需从 window.location 补上，
    // 否则登录后跳回会丢失查询参数
    if (!isAuthenticated && pathname && !pathname.startsWith('/login')) {
      const search = typeof window !== 'undefined' ? window.location.search : ''
      router.push(`/login?redirect=${encodeURIComponent(pathname + search)}`)
    }
  }, [isAuthenticated, isLoading, pathname, router])

  // 加载中或未登录时显示加载状态
  if (isLoading) {
    return <LoadingState />
  }

  if (!isAuthenticated && pathname && !pathname.startsWith('/login')) {
    return null // 将跳转到登录页
  }

  if (page) {
    if (permission.isLoading) {
      return <LoadingState />
    }

    if (permission.isError) {
      return (
        <div className="flex h-full w-full flex-col items-center justify-center gap-3 text-center">
          <ShieldX className="size-10 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">权限信息加载失败，请稍后重试</p>
          <Button size="sm" variant="outline" onClick={() => permission.refresh()}>
            重新加载
          </Button>
        </div>
      )
    }

    if (!permission.canView(page)) {
      return (
        <div className="flex h-full w-full flex-col items-center justify-center gap-3 text-center">
          <ShieldX className="size-10 text-muted-foreground" />
          <h2 className="text-lg font-semibold">无权访问此页面</h2>
          <p className="text-sm text-muted-foreground">
            当前账号没有该功能的访问权限，如有需要请联系管理员开通。
          </p>
          <Button size="sm" variant="outline" asChild>
            <Link href="/">返回首页</Link>
          </Button>
        </div>
      )
    }
  }

  return <>{children}</>
}
