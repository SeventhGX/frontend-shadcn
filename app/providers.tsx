"use client"

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { User, getUser, getToken, clearAuth, verifyToken, logout as logoutAPI } from '@/lib/auth'
import { getMyPermissions, type MyPermissions, type PageId } from '@/features/system/api'

interface AuthContextType {
  user: User | null
  isLoading: boolean
  isAuthenticated: boolean
  setUser: (user: User | null) => void
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

/**
 * 认证上下文提供者
 * 管理全局认证状态，支持多标签页同步
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUserState] = useState<User | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const router = useRouter()
  const pathname = usePathname()

  // 初始化：从 localStorage 读取用户信息
  useEffect(() => {
    const initAuth = async () => {
      const storedUser = getUser()
      const storedToken = getToken()
      console.log(storedToken, storedUser)

      if (storedToken && storedUser) {
        // 验证 token 是否仍然有效
        const isValid = await verifyToken()
        if (isValid) {
          setUserState(storedUser)
        } else {
          // Token 已过期，清除认证信息
          console.log('Token 已过期，清除认证信息')
          clearAuth()
          setUserState(null)
        }
      } else {
        setUserState(null)
      }

      setIsLoading(false)
    }

    initAuth()
  }, [])

  // 定期验证 token 有效性
  useEffect(() => {
    // 如果没有用户信息，不需要验证
    if (!user) return

    const verifyInterval = setInterval(async () => {
      const isValid = await verifyToken()
      if (!isValid) {
        console.log('Token 验证失败，清除认证信息')
        clearAuth()
        setUserState(null)
        // 如果当前不在登录页，跳转到登录页
        if (pathname && !pathname.startsWith('/login')) {
          router.push(`/login?redirect=${encodeURIComponent(pathname)}`)
        }
      }
    }, 5 * 60 * 1000) // 每 5 分钟验证一次

    return () => clearInterval(verifyInterval)
  }, [user, pathname, router])

  // 监听 localStorage 变化，实现多标签页同步
  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      // 监听 token 或 user 的变化
      if (e.key === 'auth_token' || e.key === 'auth_user') {
        if (e.newValue) {
          // token 或 user 更新了
          const storedUser = getUser()
          setUserState(storedUser)
        } else {
          // token 或 user 被清除了
          setUserState(null)
          // 如果当前不在登录页，跳转到登录页
          if (pathname && !pathname.startsWith('/login')) {
            router.push(`/login?redirect=${encodeURIComponent(pathname)}`)
          }
        }
      }
    }

    window.addEventListener('storage', handleStorageChange)

    return () => {
      window.removeEventListener('storage', handleStorageChange)
    }
  }, [pathname, router])

  const setUser = (newUser: User | null) => {
    setUserState(newUser)
  }

  const logout = async () => {
    try {
      await logoutAPI() // 调用后端注销接口
    } catch (error) {
      console.error('Logout error:', error)
    } finally {
      // 无论 API 调用成功与否，都清除本地状态
      setUserState(null)
      router.push('/login')
    }
  }

  // 基于 user state 和 token 计算 isAuthenticated
  const authenticated = !!(user && getToken())

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated: authenticated,
        setUser,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

/**
 * 使用认证上下文的 Hook
 */
export function useAuth() {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}

// ==================== 前端功能权限 ====================

interface PermissionContextType {
  /** 当前用户的生效权限；未登录或加载中为 null */
  permissions: MyPermissions | null
  isLoading: boolean
  /** 权限加载失败（此时所有已接入的页面和控件均按关闭处理） */
  isError: boolean
  /** 页面是否可见，缺项按关闭处理 */
  canView: (page: PageId) => boolean
  /** 页内控件是否可用，页面关闭时控件一律关闭 */
  canUse: (page: PageId, control: string) => boolean
  /** 重新拉取生效权限（管理员调整授权后无需重新登录） */
  refresh: () => Promise<void>
}

interface PermissionState {
  owner: string | null
  data: MyPermissions | null
  error: boolean
}

const PermissionContext = createContext<PermissionContextType | undefined>(undefined)

/**
 * 前端功能权限提供者，需放在 AuthProvider 内部
 * 按登录用户拉取 /system/users/me/permissions，标签页重新可见时自动刷新
 */
export function PermissionProvider({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated, isLoading: authLoading } = useAuth()
  // 以“用户 + Token”区分登录会话，重新登录后不会沿用上一会话的权限
  const owner = isAuthenticated && user ? `${user.user_code}\n${getToken() ?? ''}` : null

  const [state, setState] = useState<PermissionState>({ owner: null, data: null, error: false })
  // 记录当前用户，丢弃切换账号前发出的过期响应
  const ownerRef = useRef<string | null>(owner)

  const load = useCallback(
    (code: string): Promise<void> =>
      getMyPermissions().then(
        (data) => {
          if (ownerRef.current !== code) return
          setState({ owner: code, data, error: false })
        },
        (error) => {
          console.error('获取功能权限失败:', error)
          if (ownerRef.current !== code) return
          // 后台刷新失败时保留已有权限，避免网络抖动导致页面被拦截
          setState((prev) =>
            prev.owner === code && prev.data ? prev : { owner: code, data: null, error: true }
          )
        }
      ),
    []
  )

  useEffect(() => {
    ownerRef.current = owner
    if (owner !== null) load(owner)
  }, [owner, load])

  useEffect(() => {
    if (owner === null) return
    const handleVisible = () => {
      if (document.visibilityState === 'visible') load(owner)
    }
    document.addEventListener('visibilitychange', handleVisible)
    return () => document.removeEventListener('visibilitychange', handleVisible)
  }, [owner, load])

  const isCurrent = owner !== null && state.owner === owner
  const permissions = isCurrent ? state.data : null
  const isLoading = authLoading || (owner !== null && !isCurrent)
  const isError = isCurrent && state.error

  const canView = useCallback(
    (page: PageId) => permissions?.pages?.[page]?.visible === true,
    [permissions]
  )

  const canUse = useCallback(
    (page: PageId, control: string) => {
      const pagePermission = permissions?.pages?.[page]
      return pagePermission?.visible === true && pagePermission.controls?.[control] === true
    },
    [permissions]
  )

  const refresh = useCallback(async () => {
    if (owner !== null) await load(owner)
  }, [owner, load])

  return (
    <PermissionContext.Provider
      value={{ permissions, isLoading, isError, canView, canUse, refresh }}
    >
      {children}
    </PermissionContext.Provider>
  )
}

/**
 * 使用功能权限上下文的 Hook
 */
export function usePermissions() {
  const context = useContext(PermissionContext)
  if (context === undefined) {
    throw new Error('usePermissions must be used within a PermissionProvider')
  }
  return context
}
