"use client"
import { useState } from "react"
import { Check, Copy } from "lucide-react"

import { copyToClipboard } from "@/lib/utils"

export function CopyButton({ text, className, title = "复制 Markdown 源码" }: { text: string, className?: string, title?: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      className={className}
      title={title}
      onClick={async (e) => {
        e.preventDefault()
        const ok = await copyToClipboard(text, e.currentTarget)
        if (!ok) return
        setCopied(true)
        setTimeout(() => setCopied(false), 1200)
      }}
    >
      {copied ? <Check size={16} className="text-green-600" /> : <Copy size={16} />}
    </button>
  )
}
