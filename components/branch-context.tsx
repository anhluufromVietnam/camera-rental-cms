"use client"

import { createContext, useContext, useEffect, useMemo, useState, useCallback } from "react"

export interface Branch {
  id: string
  name: string
  address: string
  phone: string
  manager?: string
  isMain?: boolean
  createdAt?: number
}

interface BranchContextValue {
  branches: Branch[]
  selectedBranchId: string | null
  selectedBranch: Branch | null
  mainBranchId: string | null
  loading: boolean
  selectBranch: (branchId: string) => void
  refetchBranches: () => void
}

const BranchContext = createContext<BranchContextValue | null>(null)

export function BranchProvider({ children }: { children: React.ReactNode }) {
  const [branches, setBranches] = useState<Branch[]>([])
  const [selectedBranchId, setSelectedBranchId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const fetchBranches = useCallback(async () => {
    try {
      const res = await fetch("/api/branches")
      if (!res.ok) return
      const list: Branch[] = await res.json()
      list.sort((a, b) => Number(Boolean(b.isMain)) - Number(Boolean(a.isMain)) || a.name.localeCompare(b.name))
      setBranches(list)
    } catch {}
    finally { setLoading(false) }
  }, [])

  useEffect(() => {
    const savedBranchId = window.localStorage.getItem("selectedBranchId")
    if (savedBranchId) setSelectedBranchId(savedBranchId)
    fetchBranches()
    const interval = setInterval(fetchBranches, 30000)
    return () => clearInterval(interval)
  }, [fetchBranches])

  const mainBranchId = branches.find(b => b.isMain)?.id || branches[0]?.id || null
  const activeBranchId = selectedBranchId && branches.some(b => b.id === selectedBranchId)
    ? selectedBranchId : mainBranchId

  const selectBranch = (branchId: string) => {
    setSelectedBranchId(branchId)
    window.localStorage.setItem("selectedBranchId", branchId)
  }

  const value = useMemo(() => ({
    branches,
    selectedBranchId: activeBranchId,
    selectedBranch: branches.find(b => b.id === activeBranchId) || null,
    mainBranchId,
    loading,
    selectBranch,
    refetchBranches: fetchBranches,
  }), [branches, activeBranchId, mainBranchId, loading, fetchBranches])

  return <BranchContext.Provider value={value}>{children}</BranchContext.Provider>
}

export function useBranch() {
  const context = useContext(BranchContext)
  if (!context) throw new Error("useBranch must be used inside BranchProvider")
  return context
}

export function belongsToBranch(
  item: { branchId?: string },
  selectedBranchId: string | null,
  mainBranchId: string | null,
) {
  if (!selectedBranchId) return true
  return item.branchId ? item.branchId === selectedBranchId : selectedBranchId === mainBranchId
}
