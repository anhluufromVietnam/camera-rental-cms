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
    const { firebaseConfig, sourceUrl, syncIntervalHours, autoSyncEnabled } = await req.json()
    await pool.query(
      `INSERT INTO firebase_sync_config (id, firebase_config, sync_interval_hours, auto_sync_enabled)
       VALUES (1, $1, $2, $3)
       ON CONFLICT (id) DO UPDATE SET
         firebase_config=$1, sync_interval_hours=$2, auto_sync_enabled=$3, updated_at=NOW()`,
      [JSON.stringify({ ...firebaseConfig, _sourceUrl: sourceUrl ?? firebaseConfig?.databaseURL }),
       syncIntervalHours ?? 24, autoSyncEnabled ?? false]
    )
    return NextResponse.json({ ok: true })
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}

async function getFirebaseDb(firebaseConfig: any, appName: string) {
  const { initializeApp, getApps, deleteApp } = await import("firebase/app")
  const { getDatabase } = await import("firebase/database")
  // Xóa app cũ nếu có để tránh dùng nhầm config
  const existing = getApps().find(a => a.name === appName)
  if (existing) await deleteApp(existing)
  const app = initializeApp(firebaseConfig, appName)
  return getDatabase(app)
}

// PUT — import từ Firebase vào Postgres
export async function PUT(req: Request) {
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

    // Nếu có _sourceUrl riêng (database nguồn khác), dùng nó
    const sourceUrl = body.sourceUrl ?? firebaseConfig._sourceUrl ?? firebaseConfig.databaseURL
    const configForSource = { ...firebaseConfig, databaseURL: sourceUrl }

    const { ref, get } = await import("firebase/database")
    const db = await getFirebaseDb(configForSource, "sync-import-" + Date.now())

    let cameras = 0, bookings = 0, branches = 0, errors: string[] = []

    // Import branches
    try {
      const snap = await get(ref(db, "branches"))
      if (snap.exists()) {
        const data = snap.val() as Record<string, any>
        for (const [id, v] of Object.entries(data)) {
          try {
            await pool.query(
              `INSERT INTO settings (key, value) VALUES ($1, $2)
               ON CONFLICT (key) DO UPDATE SET value=$2, updated_at=NOW()`,
              [`branch:${id}`, JSON.stringify({ id, ...v })]
            )
            branches++
          } catch (e: any) { errors.push(`branch ${id}: ${e.message}`) }
        }
      }
    } catch (e: any) { errors.push(`đọc branches: ${e.message}`) }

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

    await pool.query("UPDATE firebase_sync_config SET last_sync_at=NOW() WHERE id=1")

    return NextResponse.json({ ok: true, cameras, bookings, branches, errors })
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}

// PATCH — export từ Postgres lên Firebase (chỉ upload những record lệch)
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

    const { ref, set } = await import("firebase/database")
    const db = await getFirebaseDb(firebaseConfig, "sync-export-" + Date.now())

    let cameras = 0, bookings = 0, skipped = 0, errors: string[] = []

    // Lấy thời điểm sync lần trước
    const { rows: cfgRows } = await pool.query("SELECT last_sync_at FROM firebase_sync_config WHERE id=1")
    const lastSync: Date | null = cfgRows[0]?.last_sync_at ?? null

    // Hàm kiểm tra: upload nếu chưa sync lần nào, hoặc record mới hơn last_sync_at
    const shouldUpload = (updatedAt: any) => {
      if (!lastSync) return true
      if (!updatedAt) return false
      return new Date(updatedAt) > lastSync
    }

    try {
      const { rows } = await pool.query("SELECT * FROM cameras")
      for (const row of rows) {
        if (!shouldUpload(row.updated_at)) { skipped++; continue }
        try {
          await set(ref(db, `cameras/${row.id}`), {
            ...(row.data ?? {}),
            id: row.id, name: row.name, brand: row.brand, model: row.model,
            dailyRate: row.daily_rate, status: row.status, branchId: row.branch_id,
            description: row.description, imageUrl: row.image_url,
            updatedAt: row.updated_at,
          })
          cameras++
        } catch (e: any) { errors.push(`camera ${row.id}: ${e.message}`) }
      }
    } catch (e: any) { errors.push(`đọc cameras từ DB: ${e.message}`) }

    try {
      const { rows } = await pool.query("SELECT * FROM bookings")
      for (const row of rows) {
        if (!shouldUpload(row.updated_at)) { skipped++; continue }
        try {
          await set(ref(db, `bookings/${row.id}`), {
            id: row.id, customerName: row.customer_name, customerEmail: row.customer_email,
            customerPhone: row.customer_phone, cameraId: row.camera_id, cameraName: row.camera_name,
            startDate: row.start_date, endDate: row.end_date, totalDays: row.total_days,
            dailyRate: row.daily_rate, totalAmount: row.total_amount, status: row.status,
            createdAt: row.created_at, adminNotes: row.admin_notes,
            depositMethod: row.deposit_method, branchId: row.branch_id,
            updatedAt: row.updated_at,
          })
          bookings++
        } catch (e: any) { errors.push(`booking ${row.id}: ${e.message}`) }
      }
    } catch (e: any) { errors.push(`đọc bookings từ DB: ${e.message}`) }

    // Lưu last_sync_at để lần sau chỉ upload record mới hơn
    await pool.query("UPDATE firebase_sync_config SET last_sync_at=NOW() WHERE id=1")

    return NextResponse.json({ ok: true, cameras, bookings, skipped, errors })
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}
