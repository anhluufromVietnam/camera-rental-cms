"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import { Textarea } from "@/components/ui/textarea"
import { RefreshCw, Download, Upload, Save, CheckCircle, AlertCircle } from "lucide-react"

interface SyncConfig {
  firebase_config: Record<string, string> | null
  sync_interval_hours: number
  auto_sync_enabled: boolean
  last_sync_at: string | null
}

interface SyncResult {
  ok?: boolean
  cameras?: number
  bookings?: number
  errors?: string[]
  error?: string
}

const INTERVAL_OPTIONS = [
  { label: "Tắt tự động", value: "0" },
  { label: "Mỗi 6 giờ", value: "6" },
  { label: "Mỗi 12 giờ", value: "12" },
  { label: "Mỗi 24 giờ", value: "24" },
  { label: "Mỗi 48 giờ", value: "48" },
  { label: "Mỗi 7 ngày", value: "168" },
]

const DEFAULT_CONFIG_KEYS = [
  "apiKey", "authDomain", "projectId", "storageBucket",
  "messagingSenderId", "appId", "databaseURL"
]

export function FirebaseSyncSettings() {
  const [config, setConfig] = useState<SyncConfig | null>(null)
  const [configJson, setConfigJson] = useState("")
  const [sourceUrl, setSourceUrl] = useState("")
  const [intervalHours, setIntervalHours] = useState("24")
  const [autoSync, setAutoSync] = useState(false)
  const [saving, setSaving] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [result, setResult] = useState<SyncResult | null>(null)
  const [jsonError, setJsonError] = useState("")

  useEffect(() => {
    fetch("/api/firebase-sync")
      .then(r => r.json())
      .then((data: SyncConfig) => {
        setConfig(data)
        if (data.firebase_config) {
          setConfigJson(JSON.stringify(data.firebase_config, null, 2))
        }
        setIntervalHours(String(data.sync_interval_hours ?? 24))
        setAutoSync(data.auto_sync_enabled ?? false)
      })
      .catch(() => {})
  }, [])

  const validateJson = (text: string) => {
    if (!text.trim()) { setJsonError(""); return true }
    // Thử parse JSON chuẩn trước
    try {
      JSON.parse(text)
      setJsonError("")
      return true
    } catch {}
    // Thử convert JS object sang JSON (key không có quotes)
    try {
      // eslint-disable-next-line no-new-func
      const obj = new Function("return (" + text + ")")()
      if (typeof obj === "object" && obj !== null) {
        setConfigJson(JSON.stringify(obj, null, 2))
        setJsonError("")
        return true
      }
    } catch {}
    setJsonError("JSON không hợp lệ")
    return false
  }

  const handleSave = async () => {
    if (!validateJson(configJson)) return
    setSaving(true)
    setResult(null)
    try {
      const firebaseConfig = configJson.trim() ? JSON.parse(configJson) : null
      const res = await fetch("/api/firebase-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firebaseConfig,
          sourceUrl: sourceUrl.trim() || undefined,
          syncIntervalHours: parseInt(intervalHours),
          autoSyncEnabled: parseInt(intervalHours) > 0,
        }),
      })
      const data = await res.json()
      setResult(data)
    } finally {
      setSaving(false)
    }
  }

  const handleUpload = async () => {
    if (!configJson.trim() && !config?.firebase_config) {
      setResult({ error: "Nhập Firebase config trước" })
      return
    }
    if (configJson.trim() && !validateJson(configJson)) return
    setUploading(true)
    setResult(null)
    try {
      const firebaseConfig = configJson.trim() ? JSON.parse(configJson) : undefined
      const res = await fetch("/api/firebase-sync", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ firebaseConfig }),
      })
      const data = await res.json()
      setResult(data)
    } finally {
      setUploading(false)
    }
  }

  const handleImport = async () => {    if (!configJson.trim() && !config?.firebase_config) {
      setResult({ error: "Nhập Firebase config trước" })
      return
    }
    if (configJson.trim() && !validateJson(configJson)) return
    setSyncing(true)
    setResult(null)
    try {
      const firebaseConfig = configJson.trim() ? JSON.parse(configJson) : undefined
      const res = await fetch("/api/firebase-sync", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ firebaseConfig, sourceUrl: sourceUrl.trim() || undefined }),
      })
      const data = await res.json()
      setResult(data)
      if (data.ok) {
        // refresh last_sync_at
        fetch("/api/firebase-sync").then(r => r.json()).then(setConfig).catch(() => {})
      }
    } finally {
      setSyncing(false)
    }
  }

  const formatDate = (s: string | null) => {
    if (!s) return "Chưa sync lần nào"
    return new Date(s).toLocaleString("vi-VN")
  }

  return (
    <div className="space-y-6">
      {/* Firebase Config */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            🔥 Firebase Config
          </CardTitle>
          <CardDescription>
            Paste Firebase config object vào đây. Dùng làm nguồn import dữ liệu.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Firebase Config (JSON)</Label>
            <Textarea
              className="font-mono text-xs min-h-[200px]"
              placeholder={`{\n  "apiKey": "...",\n  "authDomain": "...",\n  "projectId": "...",\n  "storageBucket": "...",\n  "messagingSenderId": "...",\n  "appId": "...",\n  "databaseURL": "https://..."\n}`}
              value={configJson}
              onChange={e => { setConfigJson(e.target.value); validateJson(e.target.value) }}
            />
            {jsonError && (
              <p className="text-xs text-red-500 flex items-center gap-1">
                <AlertCircle className="w-3 h-3" /> {jsonError}
              </p>
            )}
            <p className="text-xs text-muted-foreground">
              Lấy từ Firebase Console → Project Settings → Your apps → SDK setup
            </p>
          </div>

          <div className="space-y-2">
            <Label>Source Database URL (nếu khác databaseURL trong config)</Label>
            <Input
              placeholder="https://bookingcamera-default-rtdb.asia-southeast1.firebasedatabase.app/"
              value={sourceUrl}
              onChange={e => setSourceUrl(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Điền nếu dữ liệu nằm ở database khác (ví dụ Firebase cũ). Để trống nếu dùng databaseURL trong config.
            </p>
          </div>

          {/* Auto sync interval */}
          <div className="space-y-2">
            <Label>Tần suất tự động import</Label>
            <Select value={intervalHours} onValueChange={setIntervalHours}>
              <SelectTrigger className="w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {INTERVAL_OPTIONS.map(o => (
                  <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              App sẽ tự kéo dữ liệu từ Firebase theo chu kỳ này khi khởi động.
            </p>
          </div>

          <Button onClick={handleSave} disabled={saving || !!jsonError} className="w-full sm:w-auto">
            <Save className="w-4 h-4 mr-2" />
            {saving ? "Đang lưu..." : "Lưu cài đặt"}
          </Button>
        </CardContent>
      </Card>

      {/* Import controls */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Download className="w-5 h-5" />
            Import dữ liệu từ Firebase
          </CardTitle>
          <CardDescription>
            Kéo toàn bộ cameras và bookings từ Firebase về PostgreSQL local.
            Dữ liệu đã có sẽ được cập nhật, không xóa dữ liệu cũ.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-4 text-sm text-muted-foreground">
            <span>Lần sync cuối:</span>
            <Badge variant="outline">{formatDate(config?.last_sync_at ?? null)}</Badge>
          </div>

          <div className="flex flex-wrap gap-3">
            <Button
              onClick={handleImport}
              disabled={syncing || uploading}
              variant="default"
              className="w-full sm:w-auto"
            >
              <RefreshCw className={`w-4 h-4 mr-2 ${syncing ? "animate-spin" : ""}`} />
              {syncing ? "Đang import..." : "Import từ Firebase ngay"}
            </Button>

            <Button
              onClick={handleUpload}
              disabled={uploading || syncing}
              variant="outline"
              className="w-full sm:w-auto"
            >
              <Upload className={`w-4 h-4 mr-2 ${uploading ? "animate-bounce" : ""}`} />
              {uploading ? "Đang upload..." : "Upload lên Firebase"}
            </Button>
          </div>

          {result && (
            <div className={`rounded-lg border p-4 text-sm space-y-2 ${result.ok ? "border-green-200 bg-green-50 dark:bg-green-950/20" : "border-red-200 bg-red-50 dark:bg-red-950/20"}`}>
              {result.ok ? (
                <>
                  <div className="flex items-center gap-2 font-medium text-green-700 dark:text-green-400">
                    <CheckCircle className="w-4 h-4" /> Import thành công
                  </div>
                  <div className="text-muted-foreground">
                    📷 {result.cameras} cameras · 📋 {result.bookings} bookings
                  </div>
                  {result.errors && result.errors.length > 0 && (
                    <div className="text-orange-600 text-xs">
                      {result.errors.length} lỗi nhỏ: {result.errors.slice(0, 3).join(", ")}
                    </div>
                  )}
                </>
              ) : (
                <div className="flex items-center gap-2 text-red-600">
                  <AlertCircle className="w-4 h-4" /> {result.error}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
