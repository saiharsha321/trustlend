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
    dob: varchar("dob", { length: 10 }),
    emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
    passwordHash: text("password_hash"),
    role: userRole("role").notNull(),
    did: varchar("did", { length: 80 }).notNull().unique(),
    identityCredential: text("identity_credential").notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("users_email_unique").on(table.email)],
);

export const emailOtpCodes = pgTable(
  "email_otp_codes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    email: varchar("email", { length: 320 }).notNull(),
    codeHash: varchar("code_hash", { length: 64 }).notNull(),
    purpose: varchar("purpose", { length: 16 }).notNull(),
    attempts: integer("attempts").default(0).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("email_otp_codes_email_idx").on(table.email)],
);

export const sessions = pgTable("sessions", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tokenHash: varchar("token_hash", { length: 64 }).notNull().unique(),
  mfaVerified: boolean("mfa_verified").default(false).notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const authChallenges = pgTable(
  "auth_challenges",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    tokenHash: varchar("token_hash", { length: 64 }).notNull().unique(),
    purpose: varchar("purpose", { length: 24 }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("auth_challenges_expiry_idx").on(table.expiresAt)],
);

export const googleOAuthStates = pgTable(
  "google_oauth_states",
  {
    stateHash: varchar("state_hash", { length: 64 }).primaryKey(),
    nonce: varchar("nonce", { length: 128 }).notNull(),
    codeVerifier: varchar("code_verifier", { length: 128 }).notNull(),
    intent: varchar("intent", { length: 16 }).notNull(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    role: userRole("role"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("google_oauth_states_expiry_idx").on(table.expiresAt)],
);

export const oauthAccounts = pgTable(
  "oauth_accounts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    provider: varchar("provider", { length: 32 }).notNull(),
    providerAccountId: varchar("provider_account_id", { length: 255 }).notNull(),
    providerEmail: varchar("provider_email", { length: 320 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("oauth_accounts_provider_account_unique").on(table.provider, table.providerAccountId),
    uniqueIndex("oauth_accounts_user_provider_unique").on(table.userId, table.provider),
  ],
);

export const userMfa = pgTable("user_mfa", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  secretCiphertext: text("secret_ciphertext").notNull(),
  enabledAt: timestamp("enabled_at", { withTimezone: true }),
  pendingExpiresAt: timestamp("pending_expires_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const mfaRecoveryCodes = pgTable(
  "mfa_recovery_codes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    codeHash: varchar("code_hash", { length: 64 }).notNull().unique(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("mfa_recovery_codes_user_idx").on(table.userId)],
);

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
