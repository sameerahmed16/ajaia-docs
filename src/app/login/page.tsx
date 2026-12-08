import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { SEED_USERS } from "@/lib/seed";
import { LoginPicker } from "@/components/LoginPicker";
import { Logo } from "@/components/Logo";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/");
  return (
    <main className="login">
      <div className="login-card">
        <Logo />
        <h1>Sign in to your workspace</h1>
        <p className="muted">
          This demo uses seeded teammates instead of passwords. Pick anyone; open a second browser
          (or a private window) as someone else to try sharing.
        </p>
        <LoginPicker users={SEED_USERS.map((u) => ({ ...u }))} />
        <p className="login-hint">
          <b>Tip:</b> &ldquo;Q3 Launch Plan&rdquo; is owned by Alice, shared with Bob (editor) and Carol (viewer).
        </p>
      </div>
    </main>
  );
}
