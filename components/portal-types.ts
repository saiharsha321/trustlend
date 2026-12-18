import type { RiskExplanation } from "@/db/schema";

export type Role = "borrower" | "lender" | "admin" | "auditor";

export type LoanProductDto = {
  id: string;
  name: string;
  minAmount: number;
  maxAmount: number;
  minTenureMonths: number;
  maxTenureMonths: number;
  annualRateBps: number;
  active: boolean;
  createdAt: string;
};

export type RepaymentDto = {
  id: string;
  loanId: string;
  installmentNo: number;
  amount: number;
  principalPart: number;
  interestPart: number;
  status: "PENDING" | "PAID" | "OVERDUE";
  dueDate: string | null;
  paidAt: string | null;
};

export type LoanDocumentDto = {
  id: string;
  loanId: string | null;
  cid: string;
  fileName: string;
  mediaType: string;
  sizeBytes: number;
  kind?: string;
  sha256?: string;
  storageBackend?: string;
  createdAt: string;
};

export type LoanDto = {
  id: string;
  borrowerId: string;
  borrowerName: string;
  borrowerEmail: string;
  borrowerDid: string;
  productId: string;
  productName: string;
  amount: number;
  tenureMonths: number;
  purpose: string;
  monthlyIncome: number;
  existingEmiDebt: number;
  onTimeRepaymentRatio: number;
  employmentYears: number;
  priorDefaults: number;
  status: "APPLIED" | "RISK_SCORED" | "APPROVED" | "REJECTED" | "DISBURSED" | "REPAYING" | "CLOSED";
  riskScore: number | null;
  riskBand: "Low" | "Medium" | "High" | null;
  riskExplanation: RiskExplanation | null;
  decisionBy: string | null;
  decisionReason: string | null;
  annualRateBps: number;
  emiAmount: number;
  outstandingPrincipal: number;
  approvedAt: string | null;
  disbursedAt: string | null;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
  repayments: RepaymentDto[];
  documents: LoanDocumentDto[];
};

export type AdminUserDto = {
  id: string;
  fullName: string;
  email: string;
  role: Role;
  did: string;
  isActive: boolean;
  createdAt: string;
};

export type LedgerEventDto = {
  id: string;
  seq: number;
  loanId: string | null;
  eventType: string;
  actorId: string | null;
  actorRole: string | null;
  payload: Record<string, unknown>;
  payloadHash: string;
  prevHash: string;
  hash: string;
  createdAt: string;
};

export function formatDemoInr(value: number) {
  return `₹${value.toLocaleString("en-IN")} (demo)`;
}

export function statusBadgeClass(status: LoanDto["status"]) {
  if (status === "APPROVED" || status === "DISBURSED" || status === "CLOSED") return "success";
  if (status === "REJECTED") return "danger";
  return "warning";
}
