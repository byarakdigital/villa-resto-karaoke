import { sqliteTable, text, integer, index } from "drizzle-orm/sqlite-core";

/* ------------------------------- auth ------------------------------- */

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: text("role", {
    enum: ["owner", "admin", "front_desk", "karaoke", "cafe"],
  }).notNull(),
  isActive: integer("is_active").notNull().default(1),
  createdAt: integer("created_at").notNull(),
});

export const sessions = sqliteTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: integer("expires_at").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [
    index("idx_sessions_token").on(t.tokenHash),
    index("idx_sessions_user").on(t.userId),
  ],
);

export const appSettings = sqliteTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

/* ------------------------------- units ------------------------------ */

export const units = sqliteTable(
  "units",
  {
    id: text("id").primaryKey(),
    kind: text("kind", { enum: ["villa", "karaoke_room"] }).notNull(),
    code: text("code").notNull().unique(),
    name: text("name").notNull(),
    description: text("description"),
    capacity: integer("capacity").notNull().default(1),
    rentalMode: text("rental_mode", {
      enum: ["nightly", "hourly", "mixed"],
    })
      .notNull()
      .default("nightly"),
    accessMode: text("access_mode", { enum: ["public", "villa_private"] })
      .notNull()
      .default("public"),
    parentUnitId: text("parent_unit_id"),
    checkInTime: text("check_in_time").notNull().default("14:00"),
    checkOutTime: text("check_out_time").notNull().default("12:00"),
    openTime: text("open_time").notNull().default("00:00"),
    closeTime: text("close_time").notNull().default("23:59"),
    bufferMinutes: integer("buffer_minutes").notNull().default(0),
    isActive: integer("is_active").notNull().default(1),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [index("idx_units_kind").on(t.kind, t.isActive)],
);

export const ratePlans = sqliteTable(
  "rate_plans",
  {
    id: text("id").primaryKey(),
    unitId: text("unit_id")
      .notNull()
      .references(() => units.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    mode: text("mode", {
      enum: ["nightly", "hourly", "package", "half_day"],
    }).notNull(),
    durationMinutes: integer("duration_minutes"),
    price: integer("price").notNull().default(0),
    minDurationMinutes: integer("min_duration_minutes").notNull().default(0),
    extraHourPrice: integer("extra_hour_price"),
    daysOfWeek: text("days_of_week"),
    validFrom: text("valid_from"),
    validTo: text("valid_to"),
    isActive: integer("is_active").notNull().default(1),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [index("idx_rate_plans_unit").on(t.unitId, t.isActive)],
);

/* ------------------------------ guests ------------------------------ */

export const guests = sqliteTable(
  "guests",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    phone: text("phone"),
    email: text("email"),
    idNumber: text("id_number"),
    address: text("address"),
    notes: text("notes"),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [
    index("idx_guests_name").on(t.name),
    index("idx_guests_phone").on(t.phone),
  ],
);

/* ------------------------------ folios ------------------------------ */

export const folios = sqliteTable(
  "folios",
  {
    id: text("id").primaryKey(),
    code: text("code").notNull().unique(),
    guestId: text("guest_id").references(() => guests.id),
    status: text("status", { enum: ["open", "closed", "void"] })
      .notNull()
      .default("open"),
    openedAt: integer("opened_at").notNull(),
    closedAt: integer("closed_at"),
    notes: text("notes"),
  },
  (t) => [index("idx_folios_status").on(t.status)],
);

/* ----------------------------- bookings ----------------------------- */

export const bookings = sqliteTable(
  "bookings",
  {
    id: text("id").primaryKey(),
    folioId: text("folio_id")
      .notNull()
      .references(() => folios.id, { onDelete: "cascade" }),
    unitId: text("unit_id")
      .notNull()
      .references(() => units.id),
    ratePlanId: text("rate_plan_id").references(() => ratePlans.id),
    parentBookingId: text("parent_booking_id"),
    startAt: integer("start_at").notNull(),
    endAt: integer("end_at").notNull(),
    blockEndAt: integer("block_end_at").notNull(),
    status: text("status", {
      enum: [
        "hold",
        "confirmed",
        "checked_in",
        "completed",
        "cancelled",
        "expired",
        "no_show",
      ],
    })
      .notNull()
      .default("hold"),
    holdExpiresAt: integer("hold_expires_at"),
    price: integer("price").notNull().default(0),
    adults: integer("adults").notNull().default(1),
    children: integer("children").notNull().default(0),
    nights: integer("nights"),
    source: text("source", {
      enum: ["walk_in", "phone", "whatsapp", "online", "repeat"],
    })
      .notNull()
      .default("walk_in"),
    notes: text("notes"),
    createdBy: text("created_by").references(() => users.id),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
    cancelledAt: integer("cancelled_at"),
    cancelReason: text("cancel_reason"),
  },
  (t) => [
    index("idx_bookings_unit_time").on(t.unitId, t.startAt, t.blockEndAt),
    index("idx_bookings_status").on(t.status, t.holdExpiresAt),
    index("idx_bookings_folio").on(t.folioId),
    index("idx_bookings_start").on(t.startAt),
  ],
);

/* ------------------------------- cafe ------------------------------- */

export const cafeCategories = sqliteTable("cafe_categories", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const cafeItems = sqliteTable(
  "cafe_items",
  {
    id: text("id").primaryKey(),
    categoryId: text("category_id").references(() => cafeCategories.id),
    name: text("name").notNull(),
    price: integer("price").notNull(),
    isAvailable: integer("is_available").notNull().default(1),
    trackStock: integer("track_stock").notNull().default(0),
    stockQty: integer("stock_qty").notNull().default(0),
    minStock: integer("min_stock").notNull().default(0),
    unit: text("unit").notNull().default("porsi"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => [index("idx_cafe_items_category").on(t.categoryId)],
);

export const orders = sqliteTable(
  "orders",
  {
    id: text("id").primaryKey(),
    code: text("code").notNull().unique(),
    folioId: text("folio_id")
      .notNull()
      .references(() => folios.id, { onDelete: "cascade" }),
    bookingId: text("booking_id").references(() => bookings.id),
    type: text("type", { enum: ["dine_in", "takeaway", "room_charge"] })
      .notNull(),
    status: text("status", {
      enum: ["draft", "sent", "preparing", "served", "paid", "void"],
    })
      .notNull()
      .default("draft"),
    subtotal: integer("subtotal").notNull().default(0),
    discount: integer("discount").notNull().default(0),
    taxBp: integer("tax_bp").notNull().default(0),
    serviceBp: integer("service_bp").notNull().default(0),
    taxAmount: integer("tax_amount").notNull().default(0),
    serviceAmount: integer("service_amount").notNull().default(0),
    total: integer("total").notNull().default(0),
    notes: text("notes"),
    createdBy: text("created_by").references(() => users.id),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
    voidedAt: integer("voided_at"),
    voidReason: text("void_reason"),
  },
  (t) => [
    index("idx_orders_folio").on(t.folioId),
    index("idx_orders_status").on(t.status, t.createdAt),
  ],
);

export const orderItems = sqliteTable(
  "order_items",
  {
    id: text("id").primaryKey(),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    itemId: text("item_id")
      .notNull()
      .references(() => cafeItems.id),
    nameSnapshot: text("name_snapshot").notNull(),
    priceSnapshot: integer("price_snapshot").notNull(),
    qty: integer("qty").notNull(),
    notes: text("notes"),
    stockDeducted: integer("stock_deducted").notNull().default(1),
  },
  (t) => [index("idx_order_items_order").on(t.orderId)],
);

export const stockMovements = sqliteTable(
  "stock_movements",
  {
    id: text("id").primaryKey(),
    itemId: text("item_id")
      .notNull()
      .references(() => cafeItems.id, { onDelete: "cascade" }),
    qtyDelta: integer("qty_delta").notNull(),
    type: text("type", {
      enum: ["sale", "stock_in", "adjustment", "void"],
    }).notNull(),
    refId: text("ref_id"),
    note: text("note"),
    createdBy: text("created_by").references(() => users.id),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [index("idx_stock_movements_item").on(t.itemId, t.createdAt)],
);

/* ---------------------------- payments ------------------------------ */

export const paymentMethods = sqliteTable("payment_methods", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  kind: text("kind", {
    enum: ["cash", "bank_transfer", "qris", "card", "other"],
  }).notNull(),
  accountInfo: text("account_info"),
  isActive: integer("is_active").notNull().default(1),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const payments = sqliteTable(
  "payments",
  {
    id: text("id").primaryKey(),
    folioId: text("folio_id")
      .notNull()
      .references(() => folios.id, { onDelete: "cascade" }),
    bookingId: text("booking_id").references(() => bookings.id),
    orderId: text("order_id").references(() => orders.id),
    methodId: text("method_id")
      .notNull()
      .references(() => paymentMethods.id),
    amount: integer("amount").notNull(),
    referenceNo: text("reference_no"),
    proofKey: text("proof_key"),
    status: text("status", { enum: ["pending", "verified", "void"] })
      .notNull()
      .default("verified"),
    paidAt: integer("paid_at").notNull(),
    verifiedBy: text("verified_by").references(() => users.id),
    notes: text("notes"),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [
    index("idx_payments_folio").on(t.folioId),
    index("idx_payments_paid_at").on(t.paidAt),
  ],
);

/* ------------------------------ audit ------------------------------- */

export const auditLogs = sqliteTable(
  "audit_logs",
  {
    id: text("id").primaryKey(),
    actorId: text("actor_id").references(() => users.id),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: text("entity_id"),
    beforeJson: text("before_json"),
    afterJson: text("after_json"),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [index("idx_audit_entity").on(t.entity, t.entityId, t.createdAt)],
);

/* ------------------------------ types ------------------------------- */

export type User = typeof users.$inferSelect;
export type Unit = typeof units.$inferSelect;
export type RatePlan = typeof ratePlans.$inferSelect;
export type Guest = typeof guests.$inferSelect;
export type Folio = typeof folios.$inferSelect;
export type Booking = typeof bookings.$inferSelect;
export type CafeItem = typeof cafeItems.$inferSelect;
export type CafeCategory = typeof cafeCategories.$inferSelect;
export type Order = typeof orders.$inferSelect;
export type OrderItem = typeof orderItems.$inferSelect;
export type PaymentMethod = typeof paymentMethods.$inferSelect;
export type Payment = typeof payments.$inferSelect;
