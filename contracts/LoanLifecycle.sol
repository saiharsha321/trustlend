// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title LoanLifecycle
 * @notice Supporting Solidity reference contract for TrustLend (FinChain Forge 2K26).
 * Mirrors the deterministic state machine and guard rules implemented in lib/contract/loanContract.ts.
 * Note: The Vercel deployment runs the TypeScript equivalent persisted in PostgreSQL.
 */
contract LoanLifecycle {
    enum Status {
        APPLIED,
        APPROVED,
        REJECTED,
        DISBURSED,
        REPAYING,
        CLOSED
    }

    struct Loan {
        address borrower;
        address lender;
        uint256 principal;
        uint256 emiAmount;
        uint256 outstandingPrincipal;
        uint16 tenureMonths;
        uint16 paidInstallments;
        Status status;
        string decisionReason;
    }

    address public immutable admin;
    mapping(address => bool) public isLender;
    mapping(uint256 => Loan) public loans;
    mapping(uint256 => uint256[]) private principalSchedules;
    uint256 public nextLoanId = 1;

    event LoanApplied(uint256 indexed loanId, address indexed borrower, uint256 principal, uint16 tenureMonths);
    event LoanDecided(uint256 indexed loanId, address indexed lender, Status status, string reason);
    event LoanDisbursed(uint256 indexed loanId, address indexed lender, uint256 principal);
    event RepaymentRecorded(uint256 indexed loanId, address indexed borrower, uint256 amount, uint256 remainingPrincipal);
    event LoanClosed(uint256 indexed loanId);

    constructor() {
        admin = msg.sender;
    }

    modifier onlyAdmin() {
        require(msg.sender == admin, "ERR_NOT_ADMIN");
        _;
    }

    modifier onlyLender() {
        require(isLender[msg.sender], "ERR_NOT_LENDER");
        _;
    }

    function setLender(address account, bool allowed) external onlyAdmin {
        isLender[account] = allowed;
    }

    function applyLoan(
        uint256 principal,
        uint256 emiAmount,
        uint16 tenureMonths,
        uint256[] calldata principalSchedule
    ) external returns (uint256 loanId) {
        require(principal > 0, "ERR_ZERO_PRINCIPAL");
        require(emiAmount > 0, "ERR_ZERO_EMI");
        require(tenureMonths > 0, "ERR_ZERO_TENURE");
        require(principalSchedule.length == tenureMonths, "ERR_INVALID_SCHEDULE_LENGTH");
        uint256 principalSum;
        for (uint256 i = 0; i < principalSchedule.length; i++) {
            require(principalSchedule[i] > 0, "ERR_ZERO_SCHEDULED_PRINCIPAL");
            principalSum += principalSchedule[i];
        }
        require(principalSum == principal, "ERR_SCHEDULE_PRINCIPAL_MISMATCH");

        loanId = nextLoanId++;
        loans[loanId] = Loan({
            borrower: msg.sender,
            lender: address(0),
            principal: principal,
            emiAmount: emiAmount,
            outstandingPrincipal: principal,
            tenureMonths: tenureMonths,
            paidInstallments: 0,
            status: Status.APPLIED,
            decisionReason: ""
        });
        principalSchedules[loanId] = principalSchedule;

        emit LoanApplied(loanId, msg.sender, principal, tenureMonths);
    }

    function scheduledPrincipal(uint256 loanId, uint16 installment) external view returns (uint256) {
        require(installment < principalSchedules[loanId].length, "ERR_INSTALLMENT_NOT_FOUND");
        return principalSchedules[loanId][installment];
    }

    function decide(uint256 loanId, bool approved, string calldata reason) external onlyLender {
        Loan storage loan = loans[loanId];
        require(loan.borrower != address(0), "ERR_LOAN_NOT_FOUND");
        require(loan.status == Status.APPLIED, "ERR_INVALID_STATE");
        require(bytes(reason).length >= 3, "ERR_REASON_REQUIRED");

        loan.lender = msg.sender;
        loan.decisionReason = reason;
        loan.status = approved ? Status.APPROVED : Status.REJECTED;

        emit LoanDecided(loanId, msg.sender, loan.status, reason);
    }

    function disburse(uint256 loanId) external onlyLender {
        Loan storage loan = loans[loanId];
        require(loan.borrower != address(0), "ERR_LOAN_NOT_FOUND");
        require(
            loan.status != Status.DISBURSED && loan.status != Status.REPAYING && loan.status != Status.CLOSED,
            "ERR_ALREADY_DISBURSED"
        );
        require(loan.status == Status.APPROVED, "ERR_INVALID_STATE");

        loan.status = Status.DISBURSED;
        emit LoanDisbursed(loanId, msg.sender, loan.principal);
    }

    function repay(uint256 loanId, uint256 amount, uint256 principalPart) external {
        Loan storage loan = loans[loanId];
        require(loan.borrower != address(0), "ERR_LOAN_NOT_FOUND");
        require(msg.sender == loan.borrower, "ERR_NOT_BORROWER");
        require(loan.status != Status.CLOSED && loan.status != Status.REJECTED, "ERR_LOAN_CLOSED_OR_REJECTED");
        require(loan.status == Status.DISBURSED || loan.status == Status.REPAYING, "ERR_INVALID_STATE");
        require(amount > 0, "ERR_ZERO_OR_NEGATIVE_AMOUNT");
        require(amount == loan.emiAmount, "ERR_INSTALLMENT_MISMATCH");
        require(loan.paidInstallments < loan.tenureMonths, "ERR_TENURE_COMPLETE");
        require(principalPart == principalSchedules[loanId][loan.paidInstallments], "ERR_INVALID_PRINCIPAL_PART");
        require(principalPart <= loan.outstandingPrincipal, "ERR_OVERPAYMENT");

        loan.outstandingPrincipal -= principalPart;
        loan.paidInstallments += 1;

        if (loan.outstandingPrincipal == 0 && loan.paidInstallments == loan.tenureMonths) {
            loan.status = Status.CLOSED;
            emit RepaymentRecorded(loanId, msg.sender, amount, 0);
            emit LoanClosed(loanId);
        } else {
            loan.status = Status.REPAYING;
            emit RepaymentRecorded(loanId, msg.sender, amount, loan.outstandingPrincipal);
        }
    }
}
