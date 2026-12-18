import type { LoanDto } from "@/components/portal-types";

export type ContractLoanState = {
  id: string;
  borrowerId: string;
  status: LoanDto["status"];
  amount: number;
  annualRateBps: number;
  tenureMonths: number;
  emiAmount: number;
  outstandingPrincipal: number;
};

export type ContractActor = {
  id: string;
  role: "borrower" | "lender" | "admin" | "auditor";
};

export class ContractRevertError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "ContractRevertError";
    this.code = code;
  }
}

function requireCondition(condition: boolean, code: string, message: string): asserts condition {
  if (!condition) {
    throw new ContractRevertError(code, message);
  }
}

export function approveOrReject(
  loan: ContractLoanState,
  actor: ContractActor,
  decision: "APPROVED" | "REJECTED",
  reason: string,
) {
  requireCondition(actor.role === "lender", "ERR_NOT_LENDER", "Only a lender can approve or reject a loan.");
  requireCondition(
    loan.status === "APPLIED" || loan.status === "RISK_SCORED",
    "ERR_INVALID_STATE",
    `Cannot ${decision.toLowerCase()} a loan in ${loan.status} state.`,
  );
  requireCondition(
    reason.trim().length >= 3,
    "ERR_REASON_REQUIRED",
    "A decision reason of at least 3 characters is required.",
  );

  return {
    nextStatus: decision,
    decisionBy: actor.id,
    decisionReason: reason.trim(),
  };
}

export function disburse(loan: ContractLoanState, actor: ContractActor) {
  requireCondition(actor.role === "lender", "ERR_NOT_LENDER", "Only a lender can disburse a loan.");
  requireCondition(
    loan.status !== "DISBURSED" && loan.status !== "REPAYING" && loan.status !== "CLOSED",
    "ERR_ALREADY_DISBURSED",
    "Loan has already been disbursed.",
  );
  requireCondition(
    loan.status === "APPROVED",
    "ERR_INVALID_STATE",
    `Cannot disburse loan in ${loan.status} state; loan must be APPROVED first.`,
  );

  return {
    nextStatus: "DISBURSED" as const,
    outstandingPrincipal: loan.amount,
  };
}

export type PendingInstallment = {
  id: string;
  installmentNo: number;
  amount: number;
  principalPart: number;
  interestPart: number;
  status: "PENDING" | "PAID" | "OVERDUE";
};

export function repay(
  loan: ContractLoanState,
  actor: ContractActor,
  paymentAmount: number,
  nextInstallment: PendingInstallment | null,
) {
  requireCondition(
    actor.role === "borrower" && actor.id === loan.borrowerId,
    "ERR_NOT_BORROWER",
    "Only the owning borrower can repay this loan.",
  );
  requireCondition(
    loan.status !== "CLOSED" && loan.status !== "REJECTED",
    "ERR_LOAN_CLOSED_OR_REJECTED",
    `Cannot repay a ${loan.status} loan.`,
  );
  requireCondition(
    loan.status === "DISBURSED" || loan.status === "REPAYING",
    "ERR_INVALID_STATE",
    `Cannot repay loan in ${loan.status} state; loan must be DISBURSED or REPAYING.`,
  );
  requireCondition(
    Number.isFinite(paymentAmount) && paymentAmount > 0,
    "ERR_ZERO_OR_NEGATIVE_AMOUNT",
    "Repayment amount must be greater than zero.",
  );
  requireCondition(nextInstallment !== null, "ERR_NO_PENDING_INSTALLMENT", "No pending installments remain.");
  requireCondition(
    paymentAmount <= nextInstallment.amount && paymentAmount <= loan.outstandingPrincipal + nextInstallment.interestPart,
    "ERR_OVERPAYMENT",
    `Repayment of ${paymentAmount} exceeds scheduled installment (${nextInstallment.amount}).`,
  );
  requireCondition(
    paymentAmount === nextInstallment.amount,
    "ERR_INSTALLMENT_MISMATCH",
    `Repayment must match the exact installment amount (${nextInstallment.amount} demo INR).`,
  );

  const nextOutstanding = Math.max(0, loan.outstandingPrincipal - nextInstallment.principalPart);
  const nextStatus = nextOutstanding === 0 ? ("CLOSED" as const) : ("REPAYING" as const);

  return {
    nextStatus,
    nextOutstandingPrincipal: nextOutstanding,
    installmentId: nextInstallment.id,
    installmentNo: nextInstallment.installmentNo,
    principalPart: nextInstallment.principalPart,
    interestPart: nextInstallment.interestPart,
    closed: nextStatus === "CLOSED",
  };
}
