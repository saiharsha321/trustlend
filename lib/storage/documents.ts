import "server-only";
import { z } from "zod";
import { casBlobs, loanDocuments } from "@/db/schema";
import { getDb } from "@/lib/db";
import { getPinataConfig } from "@/lib/env";
import { appendLedgerEvent, type LedgerExecutor } from "@/lib/ledger/append";
import { computeCidV1, sha256Bytes } from "@/lib/storage/cid";

export type DocumentKind = "LOAN_AGREEMENT" | "INCOME_PROOF" | "OTHER";
export type StorageBackend = "ipfs-pinata" | "local-cas";

export async function storeDocumentBytes(params: {
  loanId: string | null;
  uploadedBy: string;
  actorRole: string;
  kind: DocumentKind;
  fileName: string;
  mediaType: string;
  bytes: Uint8Array;
  executor?: LedgerExecutor;
}) {
  const sha256 = sha256Bytes(params.bytes);
  let cid = "";
  let storageBackend: StorageBackend = "local-cas";
  let gatewayUrl: string | null = null;

  if (process.env.PINATA_JWT) {
    const pinata = getPinataConfig();
    const upload = new FormData();
    upload.append("file", new Blob([Buffer.from(params.bytes)], { type: params.mediaType }), params.fileName);
    upload.append(
      "pinataMetadata",
      JSON.stringify({
        name: params.fileName,
        keyvalues: { uploadedBy: params.uploadedBy, kind: params.kind },
      }),
    );

    const response = await fetch("https://api.pinata.cloud/pinning/pinFileToIPFS", {
      method: "POST",
      headers: { Authorization: `Bearer ${pinata.token}` },
      body: upload,
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
    if (!response.ok) {
      throw new Error(`Pinata upload failed with HTTP ${response.status}.`);
    }
    const payload: unknown = await response.json();
    const parsed = z.object({ IpfsHash: z.string().min(10).max(200) }).safeParse(payload);
    if (!parsed.success) {
      throw new Error("Pinata returned an invalid IPFS content identifier.");
    }
    cid = parsed.data.IpfsHash;
    storageBackend = "ipfs-pinata";
    gatewayUrl = `${pinata.gateway}/${encodeURIComponent(cid)}`;
  }

  if (!cid) {
    cid = await computeCidV1(params.bytes);
    storageBackend = "local-cas";
  }

  const save = async (tx: LedgerExecutor) => {
    if (storageBackend === "local-cas") {
      await tx
        .insert(casBlobs)
        .values({
          cid,
          sha256,
          contentBase64: Buffer.from(params.bytes).toString("base64"),
          sizeBytes: params.bytes.byteLength,
        })
        .onConflictDoNothing({ target: casBlobs.cid });
    }

    const [doc] = await tx
      .insert(loanDocuments)
      .values({
        loanId: params.loanId,
        uploadedBy: params.uploadedBy,
        kind: params.kind,
        cid,
        sha256,
        storageBackend,
        fileName: params.fileName,
        mediaType: params.mediaType,
        sizeBytes: params.bytes.byteLength,
      })
      .returning();

    await appendLedgerEvent(
      {
        loanId: params.loanId,
        eventType: "DOCUMENT_STORED",
        actorId: params.uploadedBy,
        actorRole: params.actorRole,
        payload: {
          loanId: params.loanId,
          documentId: doc.id,
          cid,
          sha256,
          kind: params.kind,
          storageBackend,
          fileName: params.fileName,
        },
      },
      tx,
    );

    return {
      document: doc,
      cid,
      sha256,
      storageBackend,
      gatewayUrl,
    };
  };

  return params.executor ? save(params.executor) : getDb().transaction(save);
}

export function generateLoanAgreementBytes(params: {
  loanId: string;
  borrowerName: string;
  borrowerDid: string;
  productName: string;
  amount: number;
  annualRateBps: number;
  tenureMonths: number;
  emiAmount: number;
  approvedAt: Date;
}): Uint8Array {
  const text = [
    "TRUSTLEND DEMO LOAN AGREEMENT (SYNTHETIC PROTOTYPE)",
    "===================================================",
    "DISCLAIMER: This document is generated for the FinChain Forge 2K26 hackathon.",
    "All amounts are SIMULATED DEMO INR. Not a real financial or legal contract.",
    "",
    `Loan ID:          ${params.loanId}`,
    `Product:          ${params.productName}`,
    `Borrower:         ${params.borrowerName}`,
    `Borrower DID:     ${params.borrowerDid}`,
    `Principal:        ${params.amount} demo INR`,
    `Annual Rate:      ${(params.annualRateBps / 100).toFixed(2)}% (${params.annualRateBps} bps)`,
    `Tenure:           ${params.tenureMonths} months`,
    `Monthly EMI:      ${params.emiAmount} demo INR`,
    `Approved At:      ${params.approvedAt.toISOString()}`,
    "",
    "Signed digitally via TrustLend Smart-Contract Engine.",
  ].join("\n");

  return new TextEncoder().encode(text);
}
