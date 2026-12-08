"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Avatar } from "./Avatar";
import { api } from "@/lib/client";
import { useToast } from "./Toast";

interface U { id: string; name: string; email: string; color: string; title: string }

export function LoginPicker({ users }: { users: U[] }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);

  async function signIn(id: string) {
    setBusy(id);
    try {
      await api("/api/auth/login", { method: "POST", json: { userId: id } });
      router.replace("/");
      router.refresh();
    } catch (e) {
      toast((e as Error).message, "error");
      setBusy(null);
    }
  }

  return (
    <ul className="login-list">
      {users.map((u) => (
        <li key={u.id}>
          <button className="login-user" onClick={() => signIn(u.id)} disabled={busy !== null}>
            <Avatar name={u.name} color={u.color} size={40} />
            <span className="login-user-text">
              <span className="login-user-name">{u.name}</span>
              <span className="muted small">{u.title} · {u.email}</span>
            </span>
            <span className="login-arrow">{busy === u.id ? "Signing in…" : "→"}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
