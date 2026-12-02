"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  UserRound,
  Plus,
  Trash2,
  RefreshCw,
  ShieldCheck,
  KeyRound,
  X,
  UserX,
} from "lucide-react";

interface SafeUser {
  id: string;
  email: string;
  role: "admin" | "user";
  hasPassword: boolean;
  otpEnabled: boolean;
  disabled: boolean;
  createdAt: string;
}

export function AdminUsersPanel() {
  const [users, setUsers] = useState<SafeUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Add-user form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<"user" | "admin">("user");
  const [newOtpEnabled, setNewOtpEnabled] = useState(true);
  const [addBusy, setAddBusy] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [rowBusyId, setRowBusyId] = useState<string | null>(null);

  // Per-row reset-password state
  const [resetPasswordId, setResetPasswordId] = useState<string | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState("");

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/users");
      if (res.status === 401) {
        window.location.reload();
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      setUsers(data.users || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const flash = (message: string) => {
    setNotice(message);
    setTimeout(() => setNotice(""), 3000);
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: newEmail.trim(),
          password: newPassword || undefined,
          role: newRole,
          otpEnabled: newOtpEnabled,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to create user");
        return;
      }
      setShowAddForm(false);
      setNewEmail("");
      setNewPassword("");
      setNewRole("user");
      setNewOtpEnabled(true);
      flash(`User ${data.user.email} created`);
      await fetchUsers();
    } catch {
      setError("Network error while creating user");
    } finally {
      setAddBusy(false);
    }
  };

  const patchUser = async (
    id: string,
    updates: Record<string, unknown>,
    successMessage?: string
  ) => {
    setRowBusyId(id);
    setError("");
    try {
      const res = await fetch(`/api/admin/users/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to update user");
        return;
      }
      if (successMessage) flash(successMessage);
      await fetchUsers();
    } catch {
      setError("Network error while updating user");
    } finally {
      setRowBusyId(null);
    }
  };

  const handleDeleteUser = async (id: string) => {
    setRowBusyId(id);
    setError("");
    try {
      const res = await fetch(`/api/admin/users/${id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to delete user");
        return;
      }
      setConfirmDeleteId(null);
      flash("User removed");
      await fetchUsers();
    } catch {
      setError("Network error while deleting user");
    } finally {
      setRowBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[#1f1f1f]">Users</h2>
          <p className="text-xs text-[#444746] mt-0.5">
            Accounts that can sign in to inbxr. Admins also unlock the admin
            console.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchUsers}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#dadce0] bg-white hover:bg-[#f8fafd] text-xs font-medium text-[#3c4043] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#0b57d0] hover:bg-[#0842a0] text-white text-xs font-medium cursor-pointer"
          >
            {showAddForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            <span>{showAddForm ? "Cancel" : "Add User"}</span>
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-800">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-[#b3261e]">
          {error}
        </div>
      )}

      {showAddForm && (
        <form
          onSubmit={handleAddUser}
          className="bg-white rounded-2xl border border-[#e1e5ea] p-4 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#444746] mb-1.5">
                Email address
              </label>
              <input
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="user@example.com"
                className="w-full px-3 py-2.5 text-xs rounded-xl border border-[#747775] text-[#1f1f1f] placeholder-[#8e918f] focus:outline-none focus:border-[#0b57d0]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#444746] mb-1.5">
                Password (min. 8 chars — optional)
              </label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Leave blank for OTP/allowlist-only"
                className="w-full px-3 py-2.5 text-xs rounded-xl border border-[#747775] text-[#1f1f1f] placeholder-[#8e918f] focus:outline-none focus:border-[#0b57d0]"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-2 text-xs text-[#444746] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={newRole === "admin"}
                onChange={(e) => setNewRole(e.target.checked ? "admin" : "user")}
                className="rounded border-[#747775] text-[#0b57d0] focus:ring-[#0b57d0]"
              />
              <span>Admin role</span>
            </label>
            <label className="inline-flex items-center gap-2 text-xs text-[#444746] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={newOtpEnabled}
                onChange={(e) => setNewOtpEnabled(e.target.checked)}
                className="rounded border-[#747775] text-[#0b57d0] focus:ring-[#0b57d0]"
              />
              <span>Allow magic-link (OTP) sign-in</span>
            </label>
          </div>
          <button
            type="submit"
            disabled={addBusy}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0b57d0] hover:bg-[#0842a0] disabled:opacity-60 text-white text-xs font-medium cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{addBusy ? "Creating..." : "Create User"}</span>
          </button>
        </form>
      )}

      <div className="bg-white rounded-2xl border border-[#e1e5ea] shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#f8fafd] border-b border-[#e1e5ea] text-[11px] font-semibold uppercase tracking-wider text-[#5f6368]">
                <th className="py-3 px-4">User</th>
                <th className="py-3 px-4 text-center">Role</th>
                <th className="py-3 px-4 text-center">Sign-in</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1f3f4] text-sm">
              {users.length === 0 && !loading ? (
                <tr>
                  <td colSpan={5} className="py-10 px-4 text-center text-xs text-[#5f6368]">
                    No users yet. Add the first user to let people sign in.
                  </td>
                </tr>
              ) : (
                users.map((user) => (
                  <tr key={user.id} className="hover:bg-[#f8fafd] transition-colors">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-[#e8f0fe] text-[#0b57d0] flex items-center justify-center shrink-0">
                          <UserRound className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="font-medium text-xs sm:text-sm truncate">
                            {user.email}
                          </div>
                          <div className="text-[11px] text-[#5f6368]">
                            Added {new Date(user.createdAt).toLocaleDateString()}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <button
                        type="button"
                        disabled={rowBusyId === user.id}
                        onClick={() =>
                          patchUser(
                            user.id,
                            { role: user.role === "admin" ? "user" : "admin" },
                            user.role === "admin"
                              ? `${user.email} demoted to user`
                              : `${user.email} promoted to admin`
                          )
                        }
                        title="Toggle admin role"
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition-colors ${
                          user.role === "admin"
                            ? "bg-[#e8f0fe] text-[#0b57d0] hover:bg-[#d3e3fd]"
                            : "bg-[#f1f3f4] text-[#5f6368] hover:bg-[#e1e5ea]"
                        }`}
                      >
                        <ShieldCheck className="w-3 h-3" />
                        {user.role === "admin" ? "Admin" : "User"}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <div className="inline-flex flex-wrap items-center justify-center gap-1">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border ${
                            user.hasPassword
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-[#f1f3f4] text-[#5f6368] border-[#e1e5ea]"
                          }`}
                        >
                          <KeyRound className="w-2.5 h-2.5" />
                          {user.hasPassword ? "Password" : "No password"}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border ${
                            user.otpEnabled
                              ? "bg-[#e8f0fe] text-[#0b57d0] border-[#d3e3fd]"
                              : "bg-[#f1f3f4] text-[#5f6368] border-[#e1e5ea]"
                          }`}
                        >
                          OTP {user.otpEnabled ? "on" : "off"}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <button
                        type="button"
                        disabled={rowBusyId === user.id}
                        onClick={() =>
                          patchUser(
                            user.id,
                            { disabled: !user.disabled },
                            user.disabled
                              ? `${user.email} re-enabled`
                              : `${user.email} disabled`
                          )
                        }
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition-colors ${
                          user.disabled
                            ? "bg-red-50 text-[#b3261e] hover:bg-red-100"
                            : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                        }`}
                      >
                        {user.disabled ? (
                          <>
                            <UserX className="w-3 h-3" /> Disabled
                          </>
                        ) : (
                          <>
                            <ShieldCheck className="w-3 h-3" /> Active
                          </>
                        )}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        {resetPasswordId === user.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <input
                              type="password"
                              autoFocus
                              value={resetPasswordValue}
                              onChange={(e) => setResetPasswordValue(e.target.value)}
                              placeholder="New password (min. 8)"
                              className="w-40 px-2.5 py-1.5 text-xs rounded-lg border border-[#747775] focus:outline-none focus:border-[#0b57d0]"
                            />
                            <button
                              type="button"
                              disabled={rowBusyId === user.id}
                              onClick={async () => {
                                await patchUser(
                                  user.id,
                                  { password: resetPasswordValue || null },
                                  resetPasswordValue
                                    ? `Password updated for ${user.email}`
                                    : `Password removed for ${user.email}`
                                );
                                setResetPasswordId(null);
                                setResetPasswordValue("");
                              }}
                              className="text-[11px] font-semibold text-[#0b57d0] hover:underline cursor-pointer"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setResetPasswordId(null);
                                setResetPasswordValue("");
                              }}
                              className="text-[11px] text-[#5f6368] hover:text-[#1f1f1f] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setResetPasswordId(user.id)}
                            title="Set or clear password"
                            className="text-[11px] text-[#0b57d0] hover:underline font-medium cursor-pointer"
                          >
                            Password
                          </button>
                        )}

                        {confirmDeleteId === user.id ? (
                          <div className="inline-flex items-center gap-1 bg-red-50 border border-red-200 rounded-full px-2 py-1">
                            <button
                              type="button"
                              disabled={rowBusyId === user.id}
                              onClick={() => handleDeleteUser(user.id)}
                              className="text-[11px] font-semibold text-[#b3261e] hover:underline px-1 cursor-pointer"
                            >
                              {rowBusyId === user.id ? "..." : "Confirm"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="text-[11px] text-[#5f6368] hover:text-[#1f1f1f] px-1 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(user.id)}
                            title={`Remove ${user.email}`}
                            className="p-1.5 rounded-full text-[#5f6368] hover:text-[#b3261e] hover:bg-red-50 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
