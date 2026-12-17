import { NextResponse } from "next/server"
import pool from "@/lib/db"

export async function GET() {
  try {
    const { rows } = await pool.query("SELECT * FROM cameras ORDER BY name ASC")
    const cameras: Record<string, any> = {}
    for (const row of rows) {
      cameras[row.id] = { ...row.data, id: row.id, name: row.name, branchId: row.branch_id, dailyRate: row.daily_rate, status: row.status, imageUrl: row.image_url }
    }
    return NextResponse.json(cameras)
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { id, name, brand, model, dailyRate, status, branchId, description, imageUrl, ...rest } = body
    await pool.query(
      `INSERT INTO cameras (id, name, brand, model, daily_rate, status, branch_id, description, image_url, data)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       ON CONFLICT (id) DO UPDATE SET
         name=$2, brand=$3, model=$4, daily_rate=$5, status=$6,
         branch_id=$7, description=$8, image_url=$9, data=$10, updated_at=NOW()`,
      [id, name, brand, model, dailyRate, status ?? "available", branchId, description, imageUrl, JSON.stringify(rest)]
    )
    return NextResponse.json({ ok: true })
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}

export async function DELETE(req: Request) {
  try {
    const { id } = await req.json()
    await pool.query("DELETE FROM cameras WHERE id=$1", [id])
    return NextResponse.json({ ok: true })
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}
