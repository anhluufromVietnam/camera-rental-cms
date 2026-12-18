"use client"
import { useState, useEffect, useCallback, useRef } from "react"

export function useCollection<T>(url: string, interval = 30000) {
  const [data, setData] = useState<T[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const intervalRef = useRef<NodeJS.Timeout | null>(null)

  const fetchData = useCallback(async () => {
    try {
      const res = await fetch(url)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const json = await res.json()
      // API có thể trả về array hoặc object {id: {...}} -- normalize về array
      const arr = Array.isArray(json) ? json : Object.values(json)
      setData(arr)
      setError(null)
    } catch (e: any) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [url])

  useEffect(() => {
    fetchData()
    intervalRef.current = setInterval(fetchData, interval)
    return () => { if (intervalRef.current) clearInterval(intervalRef.current) }
  }, [fetchData, interval])

  return { data, loading, error, refetch: fetchData }
}

export async function apiUpdate(url: string, body: any) {
  const res = await fetch(url, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

export async function apiDelete(url: string) {
  const res = await fetch(url, { method: "DELETE" })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

export async function apiPost(url: string, body: any) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}
