import { LinkSignIn } from "@/components/link-sign-in";
import { sendLink, signIn, signInWithGoogle, signUp } from "./actions";

export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { error, notice } = await searchParams;
  return (
    <main className="narrow">
      <h1>9SM Platform</h1>
      <div
        className="stripe"
        aria-hidden="true"
        style={{ margin: "14px 0 0", maxWidth: 120 }}
      >
        <i />
        <i />
        <i />
      </div>
      <p className="sub" style={{ marginTop: 18 }}>
        9SM staff sign in with Google. Clients use the email their 9SM contact set up.
      </p>
      <LinkSignIn />
      {error ? <div className="msg">{error}</div> : null}
      {notice ? <div className="msg ok">{notice}</div> : null}
      <form action={signInWithGoogle} style={{ marginBottom: 18 }}>
        <button className="btn" style={{ width: "100%", padding: "12px 16px" }}>
          Continue with Google
        </button>
      </form>
      <div className="card">
        <form className="f">
          <label>
            Or use your email
            <input type="email" name="email" autoComplete="email" required />
          </label>
          <div className="row">
            <button className="btn ghost" formAction={sendLink}>
              Email me a sign-in link
            </button>
          </div>
        </form>
      </div>
      <details style={{ marginTop: 18 }}>
        <summary className="mute small">Use a password instead</summary>
        <div className="card" style={{ marginTop: 12 }}>
          <form className="f">
            <label>
              Email
              <input type="email" name="email" autoComplete="email" required />
            </label>
            <label>
              Password
              <input
                type="password"
                name="password"
                autoComplete="current-password"
                required
              />
            </label>
            <div className="row">
              <button className="btn" formAction={signIn}>
                Sign in
              </button>
              <button className="btn ghost" formAction={signUp}>
                Create account
              </button>
            </div>
          </form>
        </div>
      </details>
    </main>
  );
}
