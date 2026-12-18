import { NextResponse } from "next/server"
import pool from "@/lib/db"

export async function GET() {
  try {
    const { rows } = await pool.query("SELECT * FROM gallery ORDER BY created_at DESC")
    return NextResponse.json(rows.map(r => ({
      id: r.id, url: r.url, caption: r.caption, ...r.data,
    })))
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const g = await req.json()
    await pool.query(
      `INSERT INTO gallery (id, url, caption, data) VALUES ($1,$2,$3,$4)
       ON CONFLICT (id) DO UPDATE SET url=$2, caption=$3, data=$4`,
      [g.id, g.url, g.caption ?? "", JSON.stringify({})]
    )
    return NextResponse.json({ ok: true })
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}

export async function DELETE(req: Request) {
  try {
    const { id } = await req.json()
    await pool.query("DELETE FROM gallery WHERE id=$1", [id])
    return NextResponse.json({ ok: true })
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}
