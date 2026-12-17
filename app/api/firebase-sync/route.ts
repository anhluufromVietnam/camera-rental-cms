import { NextResponse } from "next/server"
import pool from "@/lib/db"

// GET — đọc config hiện tại
export async function GET() {
  try {
    const { rows } = await pool.query("SELECT * FROM firebase_sync_config WHERE id=1")
    return NextResponse.json(rows[0] ?? {})
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}

// POST — lưu config
export async function POST(req: Request) {
  try {
    const { firebaseConfig, syncIntervalHours, autoSyncEnabled } = await req.json()
    await pool.query(
      `INSERT INTO firebase_sync_config (id, firebase_config, sync_interval_hours, auto_sync_enabled)
       VALUES (1, $1, $2, $3)
       ON CONFLICT (id) DO UPDATE SET
         firebase_config=$1, sync_interval_hours=$2, auto_sync_enabled=$3, updated_at=NOW()`,
      [JSON.stringify(firebaseConfig), syncIntervalHours ?? 24, autoSyncEnabled ?? false]
    )
    return NextResponse.json({ ok: true })
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}

// PUT — trigger import từ Firebase vào Postgres
export async function PUT(req: Request) {
  try {
    const body = await req.json()
    // firebaseConfig có thể từ body hoặc từ DB
    let firebaseConfig = body.firebaseConfig
    if (!firebaseConfig) {
      const { rows } = await pool.query("SELECT firebase_config FROM firebase_sync_config WHERE id=1")
      firebaseConfig = rows[0]?.firebase_config
    }
    if (!firebaseConfig) {
      return NextResponse.json({ error: "Chưa có Firebase config" }, { status: 400 })
    }

    // Dynamic import firebase-admin-free: dùng firebase client SDK phía server
    const { initializeApp, getApps, getApp } = await import("firebase/app")
    const { getDatabase, ref, get } = await import("firebase/database")

    const APP_NAME = "sync-source"
    const app = getApps().find(a => a.name === APP_NAME) ?? initializeApp(firebaseConfig, APP_NAME)
    const db = getDatabase(app)

    let cameras = 0, bookings = 0, errors: string[] = []

    // Import cameras
    try {
      const snap = await get(ref(db, "cameras"))
      if (snap.exists()) {
        const data = snap.val() as Record<string, any>
        for (const [id, v] of Object.entries(data)) {
          try {
            await pool.query(
              `INSERT INTO cameras (id, name, brand, model, daily_rate, status, branch_id, description, image_url, data)
               VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
               ON CONFLICT (id) DO UPDATE SET
                 name=$2, brand=$3, model=$4, daily_rate=$5, status=$6,
                 branch_id=$7, description=$8, image_url=$9, data=$10, updated_at=NOW()`,
              [id, v.name, v.brand, v.model, v.dailyRate ?? v.daily_rate,
               v.status ?? "available", v.branchId ?? v.branch_id,
               v.description, v.imageUrl ?? v.image_url, JSON.stringify(v)]
            )
            cameras++
          } catch (e: any) { errors.push(`camera ${id}: ${e.message}`) }
        }
      }
    } catch (e: any) { errors.push(`đọc cameras: ${e.message}`) }

    // Import bookings
    try {
      const snap = await get(ref(db, "bookings"))
      if (snap.exists()) {
        const data = snap.val() as Record<string, any>
        for (const [id, b] of Object.entries(data)) {
          try {
            await pool.query(
              `INSERT INTO bookings (id, customer_name, customer_email, customer_phone, camera_id, camera_name,
                start_date, end_date, total_days, daily_rate, total_amount, status, created_at, admin_notes, deposit_method, branch_id, data)
               VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
               ON CONFLICT (id) DO UPDATE SET
                 status=$12, admin_notes=$14, total_amount=$11, updated_at=NOW()`,
              [id, b.customerName, b.customerEmail, b.customerPhone, b.cameraId, b.cameraName,
               b.startDate, b.endDate, b.totalDays, b.dailyRate, b.totalAmount,
               b.status ?? "pending", b.createdAt, b.adminNotes, b.depositMethod, b.branchId, JSON.stringify({})]
            )
            bookings++
          } catch (e: any) { errors.push(`booking ${id}: ${e.message}`) }
        }
      }
    } catch (e: any) { errors.push(`đọc bookings: ${e.message}`) }

    // Cập nhật last_sync_at
    await pool.query("UPDATE firebase_sync_config SET last_sync_at=NOW() WHERE id=1")

    return NextResponse.json({ ok: true, cameras, bookings, errors })
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}

// PATCH — export từ Postgres lên Firebase
export async function PATCH(req: Request) {
  try {
    const body = await req.json()
    let firebaseConfig = body.firebaseConfig
    if (!firebaseConfig) {
      const { rows } = await pool.query("SELECT firebase_config FROM firebase_sync_config WHERE id=1")
      firebaseConfig = rows[0]?.firebase_config
    }
    if (!firebaseConfig) {
      return NextResponse.json({ error: "Chưa có Firebase config" }, { status: 400 })
    }

    const { initializeApp, getApps } = await import("firebase/app")
    const { getDatabase, ref, set } = await import("firebase/database")

    const APP_NAME = "sync-source"
    const app = getApps().find(a => a.name === APP_NAME) ?? initializeApp(firebaseConfig, APP_NAME)
    const db = getDatabase(app)

    let cameras = 0, bookings = 0, errors: string[] = []

    // Export cameras
    try {
      const { rows } = await pool.query("SELECT * FROM cameras")
      for (const row of rows) {
        try {
          const payload = {
            ...(row.data ?? {}),
            id: row.id,
            name: row.name,
            brand: row.brand,
            model: row.model,
            dailyRate: row.daily_rate,
            status: row.status,
            branchId: row.branch_id,
            description: row.description,
            imageUrl: row.image_url,
          }
          await set(ref(db, `cameras/${row.id}`), payload)
          cameras++
        } catch (e: any) { errors.push(`camera ${row.id}: ${e.message}`) }
      }
    } catch (e: any) { errors.push(`đọc cameras từ DB: ${e.message}`) }

    // Export bookings
    try {
      const { rows } = await pool.query("SELECT * FROM bookings")
      for (const row of rows) {
        try {
          const payload = {
            id: row.id,
            customerName: row.customer_name,
            customerEmail: row.customer_email,
            customerPhone: row.customer_phone,
            cameraId: row.camera_id,
            cameraName: row.camera_name,
            startDate: row.start_date,
            endDate: row.end_date,
            totalDays: row.total_days,
            dailyRate: row.daily_rate,
            totalAmount: row.total_amount,
            status: row.status,
            createdAt: row.created_at,
            adminNotes: row.admin_notes,
            depositMethod: row.deposit_method,
            branchId: row.branch_id,
          }
          await set(ref(db, `bookings/${row.id}`), payload)
          bookings++
        } catch (e: any) { errors.push(`booking ${row.id}: ${e.message}`) }
      }
    } catch (e: any) { errors.push(`đọc bookings từ DB: ${e.message}`) }

    return NextResponse.json({ ok: true, cameras, bookings, errors })
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}
