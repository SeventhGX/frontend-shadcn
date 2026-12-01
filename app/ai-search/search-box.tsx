"use client"

import { useRef, useState, type KeyboardEvent } from "react"
import { format } from "date-fns"
import { toast } from "sonner"
import { Clock, Loader2, Search, Star, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import {
  deleteAiSearchRecord,
  getAiSearchErrorMessage,
  getAiSearchHistory,
  setAiSearchFavorite,
  type AiSearchHistoryItem,
} from "@/features/search/api"

interface SearchBoxProps {
  value: string
  onValueChange: (value: string) => void
  onSubmit: () => void
  onSelectHistory: (item: AiSearchHistoryItem) => void
  /** 历史记录被收藏/删除后通知页面同步当前记录状态 */
  onHistoryFavoriteChange: (id: string, favorite: boolean) => void
  onHistoryDelete: (id: string) => void
  disabled?: boolean
  submitting?: boolean
  /** 筛选按钮等附加操作，放在搜索按钮左侧 */
  actions?: React.ReactNode
}

function formatTime(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : format(date, "yyyy/MM/dd HH:mm")
}

/**
 * 参考 Bing：搜索框获得焦点时拉取历史搜索记录并在下方展示，
 * 输入时按关键词过滤；支持方向键选择、收藏与删除。
 */
export function SearchBox({
  value,
  onValueChange,
  onSubmit,
  onSelectHistory,
  onHistoryFavoriteChange,
  onHistoryDelete,
  disabled,
  submitting,
  actions,
}: SearchBoxProps) {
  const [open, setOpen] = useState(false)
  const [history, setHistory] = useState<AiSearchHistoryItem[]>([])
  const [loading, setLoading] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const requestRef = useRef(0)
  const inputRef = useRef<HTMLInputElement>(null)

  const keyword = value.trim().toLowerCase()
  const filtered = keyword
    ? history.filter(item => item.question.toLowerCase().includes(keyword))
    : history

  const loadHistory = async () => {
    const requestId = ++requestRef.current
    setLoading(true)
    try {
      const res = await getAiSearchHistory()
      if (requestId === requestRef.current) setHistory(res?.data ?? [])
    } catch (error) {
      if (requestId === requestRef.current) console.error("获取搜索历史失败", error)
    } finally {
      if (requestId === requestRef.current) setLoading(false)
    }
  }

  const handleFocus = () => {
    setOpen(true)
    setActiveIndex(-1)
    void loadHistory()
  }

  const close = () => {
    setOpen(false)
    setActiveIndex(-1)
  }

  const selectHistory = (item: AiSearchHistoryItem) => {
    close()
    inputRef.current?.blur()
    onSelectHistory(item)
  }

  const submit = () => {
    if (disabled || !value.trim()) return
    close()
    inputRef.current?.blur()
    onSubmit()
  }

  const toggleFavorite = async (item: AiSearchHistoryItem) => {
    const favorite = !item.favorite
    try {
      await setAiSearchFavorite(item.id, favorite)
      setHistory(prev => prev.map(h => h.id === item.id ? { ...h, favorite } : h))
      onHistoryFavoriteChange(item.id, favorite)
    } catch (error) {
      toast.error(`${favorite ? "收藏" : "取消收藏"}失败：${getAiSearchErrorMessage(error)}`)
    }
  }

  const removeHistory = async (item: AiSearchHistoryItem) => {
    try {
      await deleteAiSearchRecord(item.id)
      setHistory(prev => prev.filter(h => h.id !== item.id))
      setActiveIndex(-1)
      onHistoryDelete(item.id)
    } catch (error) {
      toast.error(`删除失败：${getAiSearchErrorMessage(error)}`)
    }
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return
    switch (e.key) {
      case "ArrowDown":
        if (!open) {
          handleFocus()
          return
        }
        e.preventDefault()
        setActiveIndex(i => filtered.length ? (i + 1) % filtered.length : -1)
        break
      case "ArrowUp":
        e.preventDefault()
        setActiveIndex(i => filtered.length ? (i <= 0 ? filtered.length - 1 : i - 1) : -1)
        break
      case "Enter":
        e.preventDefault()
        if (open && activeIndex >= 0 && filtered[activeIndex]) {
          selectHistory(filtered[activeIndex])
        } else {
          submit()
        }
        break
      case "Escape":
        close()
        break
    }
  }

  const showPanel = open && (loading || filtered.length > 0 || history.length === 0)

  return (
    <div className="relative w-full">
      <div
        className={cn(
          "flex items-center gap-1 h-12 pl-4 pr-1.5 border bg-background shadow-sm transition-shadow",
          showPanel ? "rounded-t-3xl border-b-transparent shadow-md" : "rounded-full hover:shadow-md",
        )}
      >
        <Search className="size-4 shrink-0 text-muted-foreground" />
        <input
          ref={inputRef}
          value={value}
          onChange={(e) => {
            onValueChange(e.target.value)
            setActiveIndex(-1)
            if (!open) setOpen(true)
          }}
          onFocus={handleFocus}
          onBlur={close}
          onKeyDown={handleKeyDown}
          placeholder="有问题尽管问，AI 帮你搜索并总结"
          aria-label="AI 搜索"
          role="combobox"
          aria-expanded={showPanel}
          aria-controls="ai-search-history"
          aria-autocomplete="list"
          className="flex-1 min-w-0 h-full bg-transparent px-2 text-base outline-none placeholder:text-muted-foreground"
        />
        {value && (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="rounded-full text-muted-foreground"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              onValueChange("")
              inputRef.current?.focus()
            }}
            aria-label="清空"
          >
            <X />
          </Button>
        )}
        {actions}
        <Button
          type="button"
          size="icon"
          className="rounded-full"
          onMouseDown={(e) => e.preventDefault()}
          onClick={submit}
          disabled={disabled || !value.trim()}
          aria-label="搜索"
        >
          {submitting ? <Loader2 className="animate-spin" /> : <Search />}
        </Button>
      </div>

      {showPanel && (
        <div
          id="ai-search-history"
          role="listbox"
          // 阻止点击面板时输入框失焦导致面板提前关闭
          onMouseDown={(e) => e.preventDefault()}
          className="absolute inset-x-0 top-full z-50 -mt-px rounded-b-3xl border border-t-0 bg-background pb-2 shadow-md"
        >
          <div className="mx-4 border-t" />
          <div className="flex items-center justify-between px-5 pt-2 pb-1 text-xs text-muted-foreground">
            <span>{keyword ? "匹配的搜索记录" : "最近搜索"}</span>
            {loading && <Loader2 className="size-3 animate-spin" />}
          </div>
          {!loading && history.length === 0 && (
            <p className="px-5 py-2 text-sm text-muted-foreground">暂无搜索记录</p>
          )}
          <ul className="max-h-80 overflow-y-auto">
            {filtered.map((item, index) => (
              <li
                key={item.id}
                role="option"
                aria-selected={index === activeIndex}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => selectHistory(item)}
                className={cn(
                  "group flex cursor-pointer items-center gap-3 px-5 py-1.5 text-sm",
                  index === activeIndex && "bg-muted",
                )}
              >
                {item.favorite
                  ? <Star className="size-4 shrink-0 fill-amber-400 text-amber-400" />
                  : <Clock className="size-4 shrink-0 text-muted-foreground" />}
                <span className="flex-1 truncate" title={item.question}>{item.question}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{formatTime(item.create_time)}</span>
                <span className="flex shrink-0 items-center opacity-0 group-hover:opacity-100 group-aria-selected:opacity-100">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="size-7"
                    onClick={(e) => {
                      e.stopPropagation()
                      void toggleFavorite(item)
                    }}
                    aria-label={item.favorite ? "取消收藏" : "收藏"}
                    title={item.favorite ? "取消收藏" : "收藏"}
                  >
                    <Star className={cn(item.favorite && "fill-amber-400 text-amber-400")} />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="size-7"
                    onClick={(e) => {
                      e.stopPropagation()
                      void removeHistory(item)
                    }}
                    aria-label="删除记录"
                    title="删除记录"
                  >
                    <X />
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
