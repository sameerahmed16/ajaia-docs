"use client";
import { useRouter } from "next/navigation";
import { Avatar } from "./Avatar";
import { api } from "@/lib/client";

export function UserMenu({ user }: { user: { name: string; email: string; color: string } }) {
  const router = useRouter();
  async function switchUser() {
    await api("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }
  return (
    <div className="user-menu">
      <div className="user-meta">
        <span className="user-name">{user.name}</span>
        <span className="user-email">{user.email}</span>
      </div>
      <Avatar name={user.name} color={user.color} size={32} />
      <button className="btn btn-ghost btn-sm" onClick={switchUser} title="Sign in as a different seeded user">
        Switch user
      </button>
    </div>
  );
}
