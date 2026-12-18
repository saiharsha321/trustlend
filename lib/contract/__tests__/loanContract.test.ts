import { describe, expect, it } from "vitest";
import {
  ContractRevertError,
  approveOrReject,
  disburse,
  repay,
  type ContractActor,
  type ContractLoanState,
  type PendingInstallment,
} from "@/lib/contract/loanContract";

const lender: ContractActor = { id: "lender-1", role: "lender" };
const borrower: ContractActor = { id: "borrower-1", role: "borrower" };
const otherBorrower: ContractActor = { id: "borrower-2", role: "borrower" };

const baseLoan: ContractLoanState = {
  id: "loan-1",
  borrowerId: "borrower-1",
  status: "RISK_SCORED",
  amount: 10000,
  annualRateBps: 1200,
  tenureMonths: 2,
  emiAmount: 5075,
  outstandingPrincipal: 10000,
};

const installment1: PendingInstallment = {
  id: "rep-1",
  installmentNo: 1,
  amount: 5075,
  principalPart: 4975,
  interestPart: 100,
  status: "PENDING",
};

const installment2: PendingInstallment = {
  id: "rep-2",
  installmentNo: 2,
  amount: 5075,
  principalPart: 5025,
  interestPart: 50,
  status: "PENDING",
};

describe("smart-contract loan state machine", () => {
  // Success cases (3+)
  it("approves a RISK_SCORED loan when called by a lender with a reason", () => {
    const res = approveOrReject(baseLoan, lender, "APPROVED", "Strong synthetic cashflow");
    expect(res.nextStatus).toBe("APPROVED");
    expect(res.decisionBy).toBe("lender-1");
  });

  it("disburses an APPROVED loan", () => {
    const res = disburse({ ...baseLoan, status: "APPROVED" }, lender);
    expect(res.nextStatus).toBe("DISBURSED");
    expect(res.outstandingPrincipal).toBe(10000);
  });

  it("transitions DISBURSED -> REPAYING -> CLOSED across installments", () => {
    const r1 = repay({ ...baseLoan, status: "DISBURSED" }, borrower, 5075, installment1);
    expect(r1.nextStatus).toBe("REPAYING");
    expect(r1.nextOutstandingPrincipal).toBe(5025);

    const r2 = repay(
      { ...baseLoan, status: "REPAYING", outstandingPrincipal: 5025 },
      borrower,
      5075,
      installment2,
    );
    expect(r2.nextStatus).toBe("CLOSED");
    expect(r2.nextOutstandingPrincipal).toBe(0);
    expect(r2.closed).toBe(true);
  });

  // Failure cases (5+)
  it("rejects approval by a non-lender role", () => {
    expect(() => approveOrReject(baseLoan, borrower, "APPROVED", "Self-approve")).toThrowError(
      ContractRevertError,
    );
    try {
      approveOrReject(baseLoan, borrower, "APPROVED", "Self-approve");
    } catch (e) {
      expect((e as ContractRevertError).code).toBe("ERR_NOT_LENDER");
    }
  });

  it("rejects disbursing an unapproved loan", () => {
    expect(() => disburse(baseLoan, lender)).toThrowError(ContractRevertError);
    try {
      disburse(baseLoan, lender);
    } catch (e) {
      expect((e as ContractRevertError).code).toBe("ERR_INVALID_STATE");
    }
  });

  it("rejects disbursing twice", () => {
    expect(() => disburse({ ...baseLoan, status: "DISBURSED" }, lender)).toThrowError(ContractRevertError);
    try {
      disburse({ ...baseLoan, status: "DISBURSED" }, lender);
    } catch (e) {
      expect((e as ContractRevertError).code).toBe("ERR_ALREADY_DISBURSED");
    }
  });

  it("rejects zero or negative repayment amounts", () => {
    expect(() => repay({ ...baseLoan, status: "DISBURSED" }, borrower, 0, installment1)).toThrowError(
      ContractRevertError,
    );
    expect(() => repay({ ...baseLoan, status: "DISBURSED" }, borrower, -100, installment1)).toThrowError(
      ContractRevertError,
    );
  });

  it("rejects overpayment beyond scheduled installment", () => {
    try {
      repay({ ...baseLoan, status: "DISBURSED" }, borrower, 9000, installment1);
      expect.unreachable("Should have reverted");
    } catch (e) {
      expect((e as ContractRevertError).code).toBe("ERR_OVERPAYMENT");
    }
  });

  it("rejects repayment on a CLOSED or REJECTED loan or by another borrower", () => {
    expect(() => repay({ ...baseLoan, status: "CLOSED" }, borrower, 5075, null)).toThrowError(
      ContractRevertError,
    );
    expect(() => repay({ ...baseLoan, status: "REJECTED" }, borrower, 5075, null)).toThrowError(
      ContractRevertError,
    );
    expect(() => repay({ ...baseLoan, status: "DISBURSED" }, otherBorrower, 5075, installment1)).toThrowError(
      ContractRevertError,
    );
  });
});
