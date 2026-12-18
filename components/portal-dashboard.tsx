"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  FileText,
  Landmark,
  LayoutDashboard,
  LogOut,
  ShieldCheck,
  Users,
  WalletCards,
} from "lucide-react";
import { AdminPortal } from "@/components/admin-portal";
import { AuditorPortal } from "@/components/auditor-portal";
import { BorrowerPortal } from "@/components/borrower-portal";
import { LenderPortal } from "@/components/lender-portal";
import type {
  AdminUserDto,
  LedgerEventDto,
  LoanDto,
  LoanProductDto,
  Role,
} from "@/components/portal-types";

export type { Role };

export function PortalDashboard({ role, fullName }: { role: Role; fullName: string }) {
  const router = useRouter();
  const [borrowerTab, setBorrowerTab] = useState<"overview" | "apply" | "documents">("overview");
  const [loans, setLoans] = useState<LoanDto[]>([]);
  const [products, setProducts] = useState<LoanProductDto[]>([]);
  const [adminUsers, setAdminUsers] = useState<AdminUserDto[]>([]);
  const [events, setEvents] = useState<LedgerEventDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [logoutError, setLogoutError] = useState("");

  const refreshData = useCallback(async () => {
    try {
      const signal = AbortSignal.timeout(45_000);
      const [loansRes, productsRes, eventsRes, usersRes] = await Promise.allSettled([
        fetch("/api/loans", { cache: "no-store", signal }),
        fetch(role === "admin" ? "/api/loan-products?all=1" : "/api/loan-products", { cache: "no-store", signal }),
        fetch("/api/ledger/events", { cache: "no-store", signal }),
        role === "admin"
          ? fetch("/api/admin/users", { cache: "no-store", signal })
          : Promise.resolve(null),
      ]);

      let anyError = false;

      if (loansRes.status === "fulfilled") {
        if (loansRes.value.status === 401) {
          router.replace("/login");
          return;
        }
        if (loansRes.value.ok) {
          const d = await loansRes.value.json();
          setLoans(d.loans ?? []);
        } else {
          anyError = true;
        }
      } else {
        anyError = true;
      }

      if (productsRes.status === "fulfilled" && productsRes.value.ok) {
        const d = await productsRes.value.json();
        setProducts(d.products ?? []);
      }

      if (eventsRes.status === "fulfilled" && eventsRes.value.ok) {
        const d = await eventsRes.value.json();
        setEvents(d.events ?? []);
      }

      if (usersRes.status === "fulfilled" && usersRes.value && usersRes.value.ok) {
        const d = await usersRes.value.json();
        setAdminUsers(d.users ?? []);
      }

      setLoadError(anyError ? "Some workspace data timed out. Click Retry to reload." : "");
    } catch {
      setLoadError("Workspace request timed out or could not reach the server. Please retry.");
    } finally {
      setLoading(false);
    }
  }, [role, router]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!cancelled) {
        await refreshData();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshData]);

  async function signOut() {
    const response = await fetch("/api/auth/logout", { method: "POST" });
    if (!response.ok) {
      setLogoutError("Sign out could not reach the session store. Please retry.");
      return;
    }
    router.replace("/");
    router.refresh();
  }

  const eventsByLoan: Record<string, LedgerEventDto[]> = {};
  for (const evt of events) {
    if (!evt.loanId) continue;
    if (!eventsByLoan[evt.loanId]) eventsByLoan[evt.loanId] = [];
    eventsByLoan[evt.loanId].push(evt);
  }

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand" aria-label="TrustLend home">
          <span className="brand-mark">
            <ShieldCheck size={23} />
          </span>
          <span>TrustLend</span>
        </div>

        <nav className="side-nav" aria-label="Main navigation">
          {role === "borrower" && (
            <>
              <button
                type="button"
                className={borrowerTab === "overview" ? "nav-button active" : "nav-button"}
                onClick={() => setBorrowerTab("overview")}
              >
                <LayoutDashboard />
                <span>Overview</span>
              </button>
              <button
                type="button"
                className={borrowerTab === "apply" ? "nav-button active" : "nav-button"}
                onClick={() => setBorrowerTab("apply")}
              >
                <WalletCards />
                <span>Apply</span>
              </button>
            </>
          )}
          {role === "lender" && (
            <button type="button" className="nav-button active">
              <LayoutDashboard />
              <span>Applications</span>
            </button>
          )}
          {role === "admin" && (
            <button type="button" className="nav-button active">
              <Users />
              <span>Management</span>
            </button>
          )}
          {role === "auditor" && (
            <button type="button" className="nav-button active">
              <FileText />
              <span>Verification</span>
            </button>
          )}
        </nav>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div>
            <p className="eyebrow">FINCHAIN FORGE 2K26 · SYNTHETIC DEMO</p>
            <h1>{fullName}</h1>
          </div>
          <div className="top-actions">
            <span className="status-pill warning" style={{ textTransform: "uppercase" }}>
              <Landmark size={13} /> {role}
            </span>
            <div className="avatar">
              {fullName
                .split(" ")
                .map((n) => n[0])
                .join("")
                .slice(0, 2)}
            </div>
            <button type="button" className="icon-button" aria-label="Sign out" onClick={signOut}>
              <LogOut size={18} />
            </button>
          </div>
        </header>

        <div className="content">
          {logoutError && (
            <p className="auth-error mb-4" role="alert">
              {logoutError}
            </p>
          )}
          {loadError && (
            <div className="auth-error mb-4 flex items-center justify-between gap-3" role="alert">
              <span>{loadError}</span>
              <button
                type="button"
                className="secondary-button"
                style={{ minHeight: 34, fontSize: 12 }}
                onClick={() => {
                  setLoading(true);
                  void refreshData();
                }}
              >
                Retry
              </button>
            </div>
          )}

          {loading ? (
            <div className="card p-8 text-center text-sm text-slate-500">Loading {role} workspace…</div>
          ) : (
            <>
              {role === "borrower" && (
                <BorrowerPortal
                  loans={loans}
                  products={products}
                  eventsByLoan={eventsByLoan}
                  onRefresh={refreshData}
                  activeTab={borrowerTab}
                  setActiveTab={setBorrowerTab}
                />
              )}
              {role === "lender" && <LenderPortal loans={loans} onRefresh={refreshData} />}
              {role === "admin" && (
                <AdminPortal
                  users={adminUsers}
                  products={products}
                  events={events}
                  onRefresh={refreshData}
                />
              )}
              {role === "auditor" && <AuditorPortal loans={loans} events={events} />}
            </>
          )}
        </div>
      </section>
    </main>
  );
}
