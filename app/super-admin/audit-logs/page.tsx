"use client";

import { useCallback, useEffect, useState } from "react";
import { ShieldCheck, Search, RefreshCw, ChevronLeft, ChevronRight, Eye, X } from "lucide-react";
import { toast } from "sonner";

interface AuditLogItem {
  id: string;
  action: string;
  ipAddress: string | null;
  userAgent: string | null;
  metadata: unknown;
  createdAt: string;
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
  } | null;
  tenant: {
    id: string;
    name: string;
    slug: string;
  } | null;
}

const COMMON_ACTIONS = [
  "LOGIN_SUCCESS",
  "LOGIN_FAILED",
  "LOGOUT",
  "SIGNUP",
  "WORKSPACE_CREATED",
  "WORKSPACE_UPDATED",
  "TENANT_SUSPENDED",
  "USER_INVITED",
  "USER_UPDATED",
  "USER_BLOCKED",
  "USER_REMOVED",
  "ROLE_CHANGED",
  "SUPER_ADMIN_PLAN_CHANGED",
  "SUBSCRIPTION_RENEWED",
  "SUPER_ADMIN_IMPERSONATE_START",
  "PLATFORM_SETTING_UPDATED",
] as const;

export default function SuperAdminAuditLogsPage() {
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [inspectLog, setInspectLog] = useState<AuditLogItem | null>(null);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      const query = new URLSearchParams({
        page: page.toString(),
        limit: "30",
        ...(search ? { search } : {}),
        ...(actionFilter ? { action: actionFilter } : {}),
      });

      const res = await fetch(`/api/super-admin/audit-logs?${query.toString()}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (json.success) {
        if (Array.isArray(json.data)) {
          setLogs(json.data);
          setTotalPages(1);
          setTotalCount(json.data.length);
        } else {
          setLogs(json.data.items ?? []);
          setTotalPages(json.data.pagination?.totalPages ?? 1);
          setTotalCount(json.data.pagination?.total ?? 0);
        }
      } else {
        toast.error(json.error?.message || "Failed to load audit logs");
      }
    } catch {
      toast.error("Failed to connect to audit logs API");
    } finally {
      setLoading(false);
    }
  }, [page, search, actionFilter]);

  useEffect(() => {
    void fetchLogs();
  }, [fetchLogs]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    void fetchLogs();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-emerald-400" />
          <span>Global Audit Trail &amp; Security Logs</span>
        </h1>
        <p className="text-xs text-slate-400 mt-0.5">
          {totalCount} recorded platform events — authentication, billing, user lifecycle, and super-admin actions.
        </p>
      </div>

      {/* Filter Bar */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 shadow-lg flex flex-col md:flex-row items-center justify-between gap-4">
        <form onSubmit={handleSearchSubmit} className="relative w-full md:w-80">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by user email, workspace, or IP..."
            className="w-full rounded-xl border border-slate-700/80 bg-slate-950/60 pl-9 pr-4 py-2 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
          />
        </form>

        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          <select
            value={actionFilter}
            onChange={(e) => {
              setActionFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-700/80 bg-slate-950/60 px-3 py-2 text-xs text-slate-200 focus:outline-none"
          >
            <option value="">All Actions</option>
            {COMMON_ACTIONS.map((a) => (
              <option key={a} value={a}>{a}</option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => void fetchLogs()}
            className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Audit Log Table */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 shadow-xl overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-400 text-xs flex items-center justify-center gap-2">
            <RefreshCw className="h-4 w-4 animate-spin text-emerald-400" />
            <span>Streaming Audit Trail...</span>
          </div>
        ) : logs.length === 0 ? (
          <div className="p-12 text-center text-slate-500 text-xs">
            No audit logs recorded for query.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="border-b border-slate-800 bg-slate-950/80 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3.5">Timestamp</th>
                  <th className="px-5 py-3.5">Action Event</th>
                  <th className="px-5 py-3.5">User</th>
                  <th className="px-5 py-3.5">Workspace</th>
                  <th className="px-5 py-3.5">IP Address</th>
                  <th className="px-5 py-3.5 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-mono">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-800/30 transition">
                    <td className="px-5 py-3 text-slate-400 text-[11px] whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>

                    <td className="px-5 py-3">
                      <span className="rounded-md bg-blue-500/10 border border-blue-400/20 text-blue-300 px-2 py-0.5 text-[10.5px] font-bold">
                        {log.action}
                      </span>
                    </td>

                    <td className="px-5 py-3 font-sans">
                      {log.user ? (
                        <div className="text-slate-200 text-xs">{log.user.email}</div>
                      ) : (
                        <span className="text-slate-500 italic">System / Anonymous</span>
                      )}
                    </td>

                    <td className="px-5 py-3 font-sans">
                      {log.tenant ? (
                        <div className="text-slate-300 text-xs">{log.tenant.name}</div>
                      ) : (
                        <span className="text-slate-600">—</span>
                      )}
                    </td>

                    <td className="px-5 py-3 text-slate-400 text-[11px]">
                      {log.ipAddress || "Internal"}
                    </td>

                    <td className="px-5 py-3 text-right font-sans">
                      <button
                        type="button"
                        onClick={() => setInspectLog(log)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-700"
                      >
                        <Eye className="h-3 w-3" />
                        <span>Inspect</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="border-t border-slate-800 px-6 py-3 bg-slate-950/60 flex items-center justify-between text-xs text-slate-400">
          <span>
            Page {page} of {totalPages} ({totalCount} events)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="p-1.5 rounded-lg border border-slate-800 bg-slate-900 disabled:opacity-40 hover:bg-slate-800"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="p-1.5 rounded-lg border border-slate-800 bg-slate-900 disabled:opacity-40 hover:bg-slate-800"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {inspectLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl overflow-hidden text-xs">
            <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
              <div>
                <h3 className="text-sm font-bold text-white">{inspectLog.action}</h3>
                <p className="text-[11px] text-slate-400">{new Date(inspectLog.createdAt).toLocaleString()}</p>
              </div>
              <button type="button" onClick={() => setInspectLog(null)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-6 space-y-3">
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="rounded-xl border border-slate-800 bg-slate-950 p-2.5">
                  <div className="text-slate-500">User</div>
                  <div className="text-slate-200 font-medium truncate">{inspectLog.user?.email ?? "System"}</div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950 p-2.5">
                  <div className="text-slate-500">Workspace</div>
                  <div className="text-slate-200 font-medium truncate">{inspectLog.tenant?.name ?? "Global"}</div>
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-slate-400 mb-1">Metadata Payload</div>
                <pre className="max-h-64 overflow-auto rounded-xl border border-slate-800 bg-slate-950 p-3 text-[11px] text-emerald-300 font-mono">
                  {JSON.stringify(inspectLog.metadata ?? {}, null, 2)}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
