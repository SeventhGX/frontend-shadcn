"use client"

import * as React from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  getApiErrorMessage,
  registerUser,
  type RegisteredUser,
} from "@/features/system/api"

interface RegisterUserDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated: (user: RegisteredUser) => void
}

const emptyForm = {
  user_code: "",
  user_name: "",
  password: "",
  confirmPassword: "",
  email: "",
  phone: "",
}

export function RegisterUserDialog({ open, onOpenChange, onCreated }: RegisterUserDialogProps) {
  const [form, setForm] = React.useState(emptyForm)
  const [submitting, setSubmitting] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const update = (field: keyof typeof emptyForm) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((prev) => ({ ...prev, [field]: e.target.value }))

  const handleOpenChange = (next: boolean) => {
    if (submitting) return
    if (!next) {
      setForm(emptyForm)
      setError(null)
    }
    onOpenChange(next)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const userCode = form.user_code.trim()
    const userName = form.user_name.trim()
    if (!userCode || !userName || !form.password) {
      setError("请填写用户编号、用户名和初始密码")
      return
    }
    if (form.password !== form.confirmPassword) {
      setError("两次输入的密码不一致")
      return
    }

    setSubmitting(true)
    setError(null)
    try {
      const email = form.email.trim()
      const phone = form.phone.trim()
      const created = await registerUser({
        user_code: userCode,
        user_name: userName,
        password: form.password,
        ...(email ? { email } : {}),
        ...(phone ? { phone } : {}),
      })
      toast.success(`已创建用户 ${created.user_name}（${created.user_code}）`)
      setForm(emptyForm)
      onOpenChange(false)
      onCreated(created)
    } catch (err) {
      console.error(err)
      setError(getApiErrorMessage(err, "创建用户失败，请稍后重试"))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>新增用户</DialogTitle>
            <DialogDescription>
              新用户使用默认功能权限，创建后可在右侧为其单独配置。
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="register-user-code">用户编号 *</Label>
              <Input
                id="register-user-code"
                value={form.user_code}
                onChange={update("user_code")}
                placeholder="如工号"
                autoComplete="off"
                disabled={submitting}
                required
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="register-user-name">用户名 *</Label>
              <Input
                id="register-user-name"
                value={form.user_name}
                onChange={update("user_name")}
                placeholder="姓名"
                autoComplete="off"
                disabled={submitting}
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="register-password">初始密码 *</Label>
                <Input
                  id="register-password"
                  type="password"
                  value={form.password}
                  onChange={update("password")}
                  autoComplete="new-password"
                  disabled={submitting}
                  required
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="register-confirm-password">确认密码 *</Label>
                <Input
                  id="register-confirm-password"
                  type="password"
                  value={form.confirmPassword}
                  onChange={update("confirmPassword")}
                  autoComplete="new-password"
                  disabled={submitting}
                  required
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="register-email">邮箱</Label>
                <Input
                  id="register-email"
                  type="email"
                  value={form.email}
                  onChange={update("email")}
                  autoComplete="off"
                  disabled={submitting}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="register-phone">手机号</Label>
                <Input
                  id="register-phone"
                  value={form.phone}
                  onChange={update("phone")}
                  autoComplete="off"
                  disabled={submitting}
                />
              </div>
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
              disabled={submitting}
            >
              取消
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "创建中..." : "创建"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
