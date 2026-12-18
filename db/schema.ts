import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
  index,
} from "drizzle-orm/pg-core";

export const userRole = pgEnum("user_role", ["borrower", "lender", "admin", "auditor"]);
export const loanStatus = pgEnum("loan_status", [
  "APPLIED",
  "RISK_SCORED",
  "APPROVED",
  "REJECTED",
  "DISBURSED",
  "REPAYING",
  "CLOSED",
]);
export const repaymentStatus = pgEnum("repayment_status", ["PENDING", "PAID", "OVERDUE"]);
export const documentKind = pgEnum("document_kind", ["LOAN_AGREEMENT", "INCOME_PROOF", "OTHER"]);

export type RiskFactor = {
  feature: string;
  label: string;
  contribution: number;
  direction: "increases_risk" | "reduces_risk";
  explanation: string;
};

export type RiskExplanation = {
  probabilityOfDefault: number;
  modelVersion: string;
  topFactors: RiskFactor[];
  flags: string[];
};

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    fullName: varchar("full_name", { length: 120 }).notNull(),
    email: varchar("email", { length: 320 }).notNull(),
    passwordHash: text("password_hash").notNull(),
    role: userRole("role").notNull(),
    did: varchar("did", { length: 80 }).notNull().unique(),
    identityCredential: text("identity_credential").notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("users_email_unique").on(table.email)],
);

export const sessions = pgTable("sessions", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tokenHash: varchar("token_hash", { length: 64 }).notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const authRateLimits = pgTable(
  "auth_rate_limits",
  {
    keyHash: varchar("key_hash", { length: 64 }).primaryKey(),
    windowStartedAt: timestamp("window_started_at", { withTimezone: true }).notNull(),
    attempts: integer("attempts").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [index("auth_rate_limits_updated_at_idx").on(table.updatedAt)],
);

export const loanProducts = pgTable("loan_products", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 120 }).notNull(),
  minAmount: integer("min_amount").notNull(),
  maxAmount: integer("max_amount").notNull(),
  minTenureMonths: integer("min_tenure_months").notNull(),
  maxTenureMonths: integer("max_tenure_months").notNull(),
  annualRateBps: integer("annual_rate_bps").notNull(),
  active: boolean("active").default(true).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const loans = pgTable(
  "loans",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    borrowerId: uuid("borrower_id").notNull().references(() => users.id),
    productId: uuid("product_id").notNull().references(() => loanProducts.id),
    amount: integer("amount").notNull(),
    tenureMonths: integer("tenure_months").notNull(),
    purpose: varchar("purpose", { length: 500 }).notNull(),
    monthlyIncome: integer("monthly_income").notNull(),
    existingEmiDebt: integer("existing_emi_debt").notNull().default(0),
    onTimeRepaymentRatio: doublePrecision("on_time_repayment_ratio").notNull().default(0.95),
    employmentYears: doublePrecision("employment_years").notNull().default(1),
    priorDefaults: integer("prior_defaults").notNull().default(0),
    status: loanStatus("status").notNull().default("APPLIED"),
    riskScore: integer("risk_score"),
    riskBand: varchar("risk_band", { length: 16 }),
    riskExplanation: jsonb("risk_explanation").$type<RiskExplanation>(),
    decisionBy: uuid("decision_by").references(() => users.id),
    decisionReason: text("decision_reason"),
    annualRateBps: integer("annual_rate_bps").notNull(),
    emiAmount: integer("emi_amount").notNull().default(0),
    outstandingPrincipal: integer("outstanding_principal").notNull().default(0),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    disbursedAt: timestamp("disbursed_at", { withTimezone: true }),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("loans_borrower_idx").on(table.borrowerId),
    index("loans_status_idx").on(table.status),
  ],
);

export const repayments = pgTable(
  "repayments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    loanId: uuid("loan_id").notNull().references(() => loans.id, { onDelete: "cascade" }),
    installmentNo: integer("installment_no").notNull(),
    amount: integer("amount").notNull(),
    principalPart: integer("principal_part").notNull().default(0),
    interestPart: integer("interest_part").notNull().default(0),
    status: repaymentStatus("status").notNull().default("PENDING"),
    dueDate: timestamp("due_date", { withTimezone: true }),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("repayments_loan_idx").on(table.loanId)],
);

export const loanDocuments = pgTable("loan_documents", {
  id: uuid("id").defaultRandom().primaryKey(),
  loanId: uuid("loan_id").references(() => loans.id, { onDelete: "cascade" }),
  uploadedBy: uuid("uploaded_by").notNull().references(() => users.id),
  kind: documentKind("kind").notNull().default("OTHER"),
  cid: varchar("cid", { length: 200 }).notNull(),
  sha256: varchar("sha256", { length: 64 }).notNull(),
  storageBackend: varchar("storage_backend", { length: 24 }).notNull().default("local-cas"),
  fileName: varchar("file_name", { length: 255 }).notNull(),
  mediaType: varchar("media_type", { length: 100 }).notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const casBlobs = pgTable("cas_blobs", {
  cid: varchar("cid", { length: 200 }).primaryKey(),
  sha256: varchar("sha256", { length: 64 }).notNull(),
  contentBase64: text("content_base64").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const ledgerEvents = pgTable(
  "ledger_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    seq: integer("seq").notNull().unique(),
    loanId: uuid("loan_id").references(() => loans.id, { onDelete: "restrict" }),
    eventType: varchar("event_type", { length: 64 }).notNull(),
    actorId: uuid("actor_id").references(() => users.id),
    actorRole: varchar("actor_role", { length: 24 }),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    payloadHash: varchar("payload_hash", { length: 64 }).notNull(),
    prevHash: varchar("prev_hash", { length: 64 }).notNull(),
    hash: varchar("hash", { length: 64 }).notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("ledger_events_loan_idx").on(table.loanId)],
);
