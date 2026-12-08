/**
 * Seeded accounts. Auth is intentionally simulated (pick a user, get a signed
 * session cookie) so reviewers can exercise sharing across accounts in seconds.
 */
export const SEED_USERS = [
  { id: "u_alice", email: "alice@ajaia.dev", name: "Alice Chen", color: "#6d5dfc", title: "Product Manager" },
  { id: "u_bob", email: "bob@ajaia.dev", name: "Bob Martinez", color: "#0ea5a4", title: "Engineer" },
  { id: "u_carol", email: "carol@ajaia.dev", name: "Carol Okafor", color: "#e8590c", title: "Designer" },
] as const;

export const WELCOME_DOC = {
  id: "welcome-q3-launch-plan",
  ownerId: "u_alice",
  title: "Q3 Launch Plan (shared demo)",
  shares: [
    { userId: "u_bob", role: "editor" as const },
    { userId: "u_carol", role: "viewer" as const },
  ],
  html: `<h1>Q3 Launch Plan</h1>
<p>This document is <strong>owned by Alice</strong>, shared with <em>Bob as an editor</em> and <u>Carol as a viewer</u>. Sign in as each of them to see how access differs.</p>
<h2>Goals</h2>
<ol><li><p>Ship the new onboarding flow to 100% of workspaces</p></li><li><p>Cut time-to-first-document below 60 seconds</p></li><li><p>Publish the launch announcement</p></li></ol>
<h2>Open questions</h2>
<ul><li><p>Do we need a migration guide for existing teams?</p></li><li><p>Who owns the support macro updates?</p></li></ul>
<blockquote><p>Tip: edits autosave. If two people edit at once, the second save is detected as a conflict instead of silently overwriting the first.</p></blockquote>`,
};
