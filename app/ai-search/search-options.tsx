"use client"

import { SlidersHorizontal } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"
import type { AiSearchOptions } from "@/features/search/api"

/** 表单状态：列表字段以逗号/空格分隔的文本保存，提交时再转换 */
export interface SearchOptionsForm {
  after: string
  before: string
  languages: string[]
  count: string
  sites: string
  excludeSites: string
  needContent: boolean
}

export const emptySearchOptions: SearchOptionsForm = {
  after: "",
  before: "",
  languages: [],
  count: "",
  sites: "",
  excludeSites: "",
  needContent: false,
}

const languageOptions = [
  { value: "zh", label: "中文" },
  { value: "en", label: "英文" },
]

function splitList(text: string) {
  return text.split(/[\s,，、]+/).map(s => s.trim()).filter(Boolean)
}

/** 只提交用户显式设置的选项；全部未设置时返回 undefined，由 AI 自行推断 */
export function toAiSearchOptions(form: SearchOptionsForm): AiSearchOptions | undefined {
  const options: AiSearchOptions = {}
  if (form.after) options.after = form.after
  if (form.before) options.before = form.before
  if (form.languages.length) options.languages = form.languages
  const count = Number.parseInt(form.count, 10)
  if (Number.isFinite(count)) options.count = Math.min(50, Math.max(1, count))
  const sites = splitList(form.sites)
  if (sites.length) options.sites = sites
  const excludeSites = splitList(form.excludeSites)
  if (excludeSites.length) options.exclude_sites = excludeSites
  if (form.needContent) options.need_content = true
  return Object.keys(options).length ? options : undefined
}

export function countActiveOptions(form: SearchOptionsForm) {
  return Object.keys(toAiSearchOptions(form) ?? {}).length
}

interface SearchOptionsPopoverProps {
  value: SearchOptionsForm
  onChange: (value: SearchOptionsForm) => void
}

export function SearchOptionsPopover({ value, onChange }: SearchOptionsPopoverProps) {
  const activeCount = countActiveOptions(value)
  const update = (patch: Partial<SearchOptionsForm>) => onChange({ ...value, ...patch })

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className={cn("rounded-full text-muted-foreground", activeCount > 0 && "text-foreground")}
          title="搜索筛选"
        >
          <SlidersHorizontal />
          <span className="hidden sm:inline">筛选{activeCount > 0 ? `（${activeCount}）` : ""}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 space-y-4">
        <div className="flex items-center justify-between">
          <p className="font-medium text-sm">搜索筛选</p>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs"
            onClick={() => onChange(emptySearchOptions)}
            disabled={activeCount === 0}
          >
            重置
          </Button>
        </div>
        <p className="text-xs text-muted-foreground -mt-2">未设置的选项由 AI 根据问题自动推断。</p>

        <div className="space-y-1.5">
          <Label className="text-xs">发布时间</Label>
          <div className="flex items-center gap-2">
            <Input
              type="date"
              value={value.after}
              max={value.before || undefined}
              onChange={(e) => update({ after: e.target.value })}
              aria-label="发布于此日期之后"
              className="h-8 text-xs"
            />
            <span className="text-muted-foreground text-xs">至</span>
            <Input
              type="date"
              value={value.before}
              min={value.after || undefined}
              onChange={(e) => update({ before: e.target.value })}
              aria-label="发布于此日期之前"
              className="h-8 text-xs"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs">语言</Label>
          <div className="flex items-center gap-4">
            {languageOptions.map(option => (
              <label key={option.value} className="flex items-center gap-1.5 text-sm">
                <Checkbox
                  checked={value.languages.includes(option.value)}
                  onCheckedChange={(checked) => update({
                    languages: checked
                      ? [...value.languages, option.value]
                      : value.languages.filter(l => l !== option.value),
                  })}
                />
                {option.label}
              </label>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="ai-search-count" className="text-xs">每个子查询结果数（1～50，默认 10）</Label>
          <Input
            id="ai-search-count"
            type="number"
            min={1}
            max={50}
            value={value.count}
            onChange={(e) => update({ count: e.target.value })}
            placeholder="10"
            className="h-8"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="ai-search-sites" className="text-xs">限定站点</Label>
          <Input
            id="ai-search-sites"
            value={value.sites}
            onChange={(e) => update({ sites: e.target.value })}
            placeholder="例如 gov.cn, example.org"
            className="h-8"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="ai-search-exclude-sites" className="text-xs">排除站点</Label>
          <Input
            id="ai-search-exclude-sites"
            value={value.excludeSites}
            onChange={(e) => update({ excludeSites: e.target.value })}
            placeholder="多个域名用逗号或空格分隔"
            className="h-8"
          />
        </div>

        <div className="flex items-center justify-between">
          <Label htmlFor="ai-search-need-content" className="text-xs">附带网页正文</Label>
          <Switch
            id="ai-search-need-content"
            checked={value.needContent}
            onCheckedChange={(needContent) => update({ needContent })}
          />
        </div>
      </PopoverContent>
    </Popover>
  )
}
