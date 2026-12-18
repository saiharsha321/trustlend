const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("LoanLifecycle", function () {
  async function deployFixture() {
    const [admin, lender, borrower, outsider] = await ethers.getSigners();
    const Factory = await ethers.getContractFactory("LoanLifecycle");
    const contract = await Factory.deploy();
    await contract.setLender(lender.address, true);
    return { contract, admin, lender, borrower, outsider };
  }

  it("executes full lifecycle APPLIED -> APPROVED -> DISBURSED -> REPAYING -> CLOSED", async function () {
    const { contract, lender, borrower } = await deployFixture();

    await contract.connect(borrower).applyLoan(10000, 5075, 2, [4975, 5025]);
    await contract.connect(lender).decide(1, true, "Verified synthetic cashflow");
    await contract.connect(lender).disburse(1);

    await contract.connect(borrower).repay(1, 5075, 4975);
    let loan = await contract.loans(1);
    expect(loan.status).to.equal(4n); // REPAYING
    expect(loan.outstandingPrincipal).to.equal(5025n);

    await contract.connect(borrower).repay(1, 5075, 5025);
    loan = await contract.loans(1);
    expect(loan.status).to.equal(5n); // CLOSED
    expect(loan.outstandingPrincipal).to.equal(0n);
  });

  it("reverts when non-lender tries to approve", async function () {
    const { contract, borrower } = await deployFixture();
    await contract.connect(borrower).applyLoan(10000, 5075, 2, [4975, 5025]);
    await expect(contract.connect(borrower).decide(1, true, "Self-approve")).to.be.revertedWith("ERR_NOT_LENDER");
  });

  it("reverts when disbursing an unapproved loan or disbursing twice", async function () {
    const { contract, lender, borrower } = await deployFixture();
    await contract.connect(borrower).applyLoan(10000, 5075, 2, [4975, 5025]);
    await expect(contract.connect(lender).disburse(1)).to.be.revertedWith("ERR_INVALID_STATE");

    await contract.connect(lender).decide(1, true, "Approved");
    await contract.connect(lender).disburse(1);
    await expect(contract.connect(lender).disburse(1)).to.be.revertedWith("ERR_ALREADY_DISBURSED");
  });

  it("reverts on invalid repayment amount, closed loan, or wrong borrower", async function () {
    const { contract, lender, borrower, outsider } = await deployFixture();
    await contract.connect(borrower).applyLoan(10000, 5075, 1, [10000]);
    await contract.connect(lender).decide(1, true, "Approved");
    await contract.connect(lender).disburse(1);

    await expect(contract.connect(outsider).repay(1, 5075, 10000)).to.be.revertedWith("ERR_NOT_BORROWER");
    await expect(contract.connect(borrower).repay(1, 9000, 9000)).to.be.revertedWith("ERR_INSTALLMENT_MISMATCH");

    await contract.connect(borrower).repay(1, 5075, 10000);
    await expect(contract.connect(borrower).repay(1, 5075, 0)).to.be.revertedWith("ERR_LOAN_CLOSED_OR_REJECTED");
  });

  it("requires the exact scheduled principal and a schedule that sums to principal", async function () {
    const { contract, lender, borrower } = await deployFixture();
    await expect(contract.connect(borrower).applyLoan(10000, 5075, 2, [4000, 5000]))
      .to.be.revertedWith("ERR_SCHEDULE_PRINCIPAL_MISMATCH");
    await expect(contract.connect(borrower).applyLoan(10000, 5075, 2, [10000]))
      .to.be.revertedWith("ERR_INVALID_SCHEDULE_LENGTH");

    await contract.connect(borrower).applyLoan(10000, 5075, 2, [4975, 5025]);
    await contract.connect(lender).decide(1, true, "Approved");
    await contract.connect(lender).disburse(1);

    await expect(contract.connect(borrower).repay(1, 5075, 10000))
      .to.be.revertedWith("ERR_INVALID_PRINCIPAL_PART");
    await expect(contract.connect(borrower).repay(1, 5075, 4974))
      .to.be.revertedWith("ERR_INVALID_PRINCIPAL_PART");

    await contract.connect(borrower).repay(1, 5075, 4975);
    const loan = await contract.loans(1);
    expect(loan.status).to.equal(4n);
    expect(loan.outstandingPrincipal).to.equal(5025n);
  });

  it("closes only after the scheduled principal is fully repaid", async function () {
    const { contract, lender, borrower } = await deployFixture();
    await contract.connect(borrower).applyLoan(10000, 5075, 2, [4975, 5025]);
    await contract.connect(lender).decide(1, true, "Approved");
    await contract.connect(lender).disburse(1);

    await contract.connect(borrower).repay(1, 5075, 4975);
    let loan = await contract.loans(1);
    expect(loan.status).to.equal(4n);
    expect(loan.outstandingPrincipal).to.equal(5025n);

    await contract.connect(borrower).repay(1, 5075, 5025);
    loan = await contract.loans(1);
    expect(loan.status).to.equal(5n);
    expect(loan.outstandingPrincipal).to.equal(0n);
  });
});
