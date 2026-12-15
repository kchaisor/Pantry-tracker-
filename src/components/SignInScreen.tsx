interface SignInScreenProps {
  loading: boolean
  state: 'signed-out' | 'forbidden'
  devSignIn: boolean
  allowlistConfigured: boolean
  onDevSignIn: () => void
}

export function SignInScreen({
  loading,
  state,
  devSignIn,
  allowlistConfigured,
  onDevSignIn,
}: SignInScreenProps) {
  return (
    <div className="app sign-in-screen">
      <main className="sign-in-card">
        <p className="sign-in-kicker">Pantry test</p>
        <h1>Sign in</h1>
        {loading ? <p>Checking your Grok Build session.</p> : null}
        {!loading && state === 'signed-out' ? (
          <p>Sign in with your Grok Build account to open the shared pantry.</p>
        ) : null}
        {!loading && state === 'forbidden' ? (
          <p>
            This pantry is only for Kelvin and Emily.
            {allowlistConfigured
              ? ' This account is not on the allowlist.'
              : ' Set PANTRY_ALLOWLIST to REPLACE_WITH_KELVIN_EMAIL,REPLACE_WITH_EMILY_EMAIL using the real Grok Build emails.'}
          </p>
        ) : null}
        {!loading && state === 'signed-out' && devSignIn ? (
          <button type="button" className="primary-btn sign-in-btn" onClick={onDevSignIn}>
            Sign in
          </button>
        ) : null}
      </main>
    </div>
  )
}
