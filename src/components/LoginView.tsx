import React, { useEffect, useState } from 'react';

export type LoginMode = 'login' | 'register' | 'forgot';

interface LoginViewProps {
  storeName: string;
  initialMode?: LoginMode;
  authError?: string;
  onClearError?: () => void;
  onGoogleSignIn: () => Promise<boolean>;
  onEmailSignIn: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  onEmailRegister: (
    fullName: string,
    email: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string; message?: string }>;
  onPasswordReset: (email: string) => Promise<{ ok: boolean; error?: string; message?: string }>;
  onBackHome?: () => void;
}

const EMAIL_RE = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

export const LoginView: React.FC<LoginViewProps> = ({
  storeName,
  initialMode = 'login',
  authError = '',
  onClearError,
  onGoogleSignIn,
  onEmailSignIn,
  onEmailRegister,
  onPasswordReset,
}) => {
  const [mode, setMode] = useState<LoginMode>(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [touched, setTouched] = useState<{
    name: boolean;
    email: boolean;
    password: boolean;
    confirm: boolean;
  }>({ name: false, email: false, password: false, confirm: false });

  const [googleBusy, setGoogleBusy] = useState(false);
  const [submitBusy, setSubmitBusy] = useState(false);
  const [localError, setLocalError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    setMode(initialMode);
    setLocalError('');
    setSuccessMsg('');
    setTouched({ name: false, email: false, password: false, confirm: false });
  }, [initialMode]);

  const switchMode = (next: LoginMode) => {
    setMode(next);
    setLocalError('');
    setSuccessMsg('');
    setTouched({ name: false, email: false, password: false, confirm: false });
    onClearError?.();
  };

  const nameInvalid = mode === 'register' && touched.name && fullName.trim().length < 2;
  const emailInvalid = touched.email && !EMAIL_RE.test(email.trim());
  const passwordInvalid =
    mode !== 'forgot' &&
    touched.password &&
    (mode === 'register' ? password.length < 6 : password.length === 0);
  const confirmInvalid =
    mode === 'register' && touched.confirm && (confirmPassword !== password || confirmPassword.length < 6);

  const displayError = localError || authError;

  const handleGoogleClick = async () => {
    setLocalError('');
    setSuccessMsg('');
    onClearError?.();
    setGoogleBusy(true);
    try {
      await onGoogleSignIn();
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError('');
    setSuccessMsg('');
    onClearError?.();

    const trimmedEmail = email.trim();
    const isEmailBad = !EMAIL_RE.test(trimmedEmail);

    if (mode === 'forgot') {
      setTouched({ name: false, email: true, password: false, confirm: false });
      if (isEmailBad) return;
      setSubmitBusy(true);
      try {
        const res = await onPasswordReset(trimmedEmail);
        if (!res.ok) {
          setLocalError(res.error || 'Could not send reset link.');
        } else {
          setSuccessMsg(
            res.message || `Password reset link sent to ${trimmedEmail}. Please check your inbox.`
          );
        }
      } finally {
        setSubmitBusy(false);
      }
      return;
    }

    if (mode === 'register') {
      setTouched({ name: true, email: true, password: true, confirm: true });
      if (
        fullName.trim().length < 2 ||
        isEmailBad ||
        password.length < 6 ||
        confirmPassword !== password
      ) {
        return;
      }
      setSubmitBusy(true);
      try {
        const res = await onEmailRegister(fullName.trim(), trimmedEmail, password);
        if (!res.ok) {
          setLocalError(res.error || 'Registration failed.');
        } else if (res.message) {
          setSuccessMsg(res.message);
        }
      } finally {
        setSubmitBusy(false);
      }
      return;
    }

    // Login mode
    setTouched({ name: false, email: true, password: true, confirm: false });
    if (isEmailBad || password.length === 0) return;

    setSubmitBusy(true);
    try {
      const res = await onEmailSignIn(trimmedEmail, password);
      if (!res.ok) {
        setLocalError(res.error || 'Invalid email or password.');
      }
    } finally {
      setSubmitBusy(false);
    }
  };

  const headlinePrefix =
    mode === 'register' ? 'Create' : mode === 'forgot' ? 'Recover' : 'Welcome';
  const headlineAccent =
    mode === 'register' ? 'Account' : mode === 'forgot' ? 'Access' : 'Back';
  const eyebrowText =
    mode === 'register'
      ? 'NEW MEMBER REGISTRATION'
      : mode === 'forgot'
      ? 'PASSWORD RECOVERY'
      : 'SECURE ACCOUNT ACCESS';
  const cardTitle =
    mode === 'register'
      ? 'Create your account'
      : mode === 'forgot'
      ? 'Reset your password'
      : 'Sign in to continue';
  const cardSubtitle =
    mode === 'register'
      ? `Join ${storeName} for fast organic orders & tracking`
      : mode === 'forgot'
      ? 'We will email you a secure password reset link'
      : 'Access your account securely';

  return (
    <main className="ku-offertopup-login login-page">
      <div className="login-orb login-orb-one" aria-hidden="true" />
      <div className="login-orb login-orb-two" aria-hidden="true" />

      <section className="login-shell">
        {/* Left Intro + Tilted Mobile Security Visual (Exact OfferTopUp Structure) */}
        <div className="login-intro">
          <div className="login-intro-copy">
            <span className="login-eyebrow">
              <i />
              {eyebrowText}
            </span>
            <h1>
              {headlinePrefix} <strong>{headlineAccent}</strong>
            </h1>
            <p>
              Fast, secure and simple access to your {storeName} account.
            </p>
            <span className="login-accent-line" />
          </div>

          <div className="login-visual" aria-hidden="true">
            <div className="visual-ring ring-one" />
            <div className="visual-ring ring-two" />
            <div className="login-phone">
              <span className="phone-speaker" />
              <div className="phone-avatar">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="8" r="3.2" />
                  <path d="M5.8 19c.5-3.2 2.8-5 6.2-5s5.7 1.8 6.2 5" />
                </svg>
              </div>
              <span className="phone-field" />
              <span className="phone-field short" />
            </div>
            <span className="visual-chip chip-lock">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="5" y="10" width="14" height="10" rx="3" />
                <path d="M8 10V7a4 4 0 0 1 8 0v3" />
              </svg>
            </span>
            <span className="visual-chip chip-shield">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 3 5 6v5c0 4.6 2.8 7.8 7 10 4.2-2.2 7-5.4 7-10V6l-7-3Z" />
                <path d="m9 12 2 2 4-4" />
              </svg>
            </span>
          </div>
        </div>

        {/* Right Floating Card */}
        <div className="login-card">
          <header className="login-card-head">
            <span className="login-card-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                <path d="M12 3 5 6v5c0 4.6 2.8 7.8 7 10 4.2-2.2 7-5.4 7-10V6l-7-3Z" />
                <circle cx="12" cy="10" r="2.1" />
                <path d="M8.7 16c.5-1.8 1.6-2.7 3.3-2.7s2.8.9 3.3 2.7" />
              </svg>
            </span>
            <div>
              <h2>{cardTitle}</h2>
              <p>{cardSubtitle}</p>
            </div>
          </header>

          {/* Primary Google 1-Click Sign In (SocialLogin) */}
          <div className="google-login-wrap">
            <div className="social-login">
              <button
                type="button"
                className="social-google-button"
                disabled={googleBusy || submitBusy}
                onClick={() => void handleGoogleClick()}
              >
                <span className="google-mark" aria-hidden="true">
                  <svg viewBox="0 0 18 18" xmlns="http://www.w3.org/2000/svg">
                    <path
                      d="M17.64 9.2c0-.64-.06-1.12-.18-1.62H9v3.2h4.97a4.25 4.25 0 0 1-1.84 2.79l2.78 2.16c1.62-1.5 2.73-3.7 2.73-6.53Z"
                      fill="#4285F4"
                    />
                    <path
                      d="M9 18c2.43 0 4.47-.8 5.91-2.17l-2.78-2.16c-.77.52-1.76.88-3.13.88-2.34 0-4.33-1.58-5.04-3.7l-2.87 2.21A8.92 8.92 0 0 0 9 18Z"
                      fill="#34A853"
                    />
                    <path
                      d="M3.96 10.85A5.4 5.4 0 0 1 3.68 9c0-.64.1-1.26.28-1.85L1.09 4.93A9 9 0 0 0 0 9c0 1.46.35 2.84 1.09 4.07l2.87-2.22Z"
                      fill="#FBBC05"
                    />
                    <path
                      d="M9 3.45c1.47 0 2.79.51 3.83 1.51l2.15-2.15A8.9 8.9 0 0 0 1.09 4.93l2.87 2.22C4.67 5.03 6.66 3.45 9 3.45Z"
                      fill="#EA4335"
                    />
                  </svg>
                </span>
                <span className="google-copy">
                  <strong>{googleBusy ? 'Connecting...' : 'Continue with Google'}</strong>
                  <small>Quick and secure sign in</small>
                </span>
                {googleBusy ? (
                  <span className="google-spinner" aria-hidden="true" />
                ) : (
                  <span className="google-arrow" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M5 12h14M14 7l5 5-5 5" />
                    </svg>
                  </span>
                )}
              </button>
            </div>
          </div>

          <div className="login-divider">
            <span />
            <small>
              {mode === 'register'
                ? 'OR REGISTER WITH EMAIL'
                : mode === 'forgot'
                ? 'OR RESET VIA EMAIL'
                : 'OR CONTINUE WITH EMAIL'}
            </small>
            <span />
          </div>

          <form className="credential-form" onSubmit={(e) => void handleFormSubmit(e)} noValidate>
            {mode === 'register' && (
              <div className="field-group">
                <label htmlFor="login-fullname">Full Name</label>
                <div className={`field-control${nameInvalid ? ' invalid' : ''}`}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <circle cx="12" cy="8" r="3.5" />
                    <path d="M5 19c.7-3.5 3.2-5.2 7-5.2s6.3 1.7 7 5.2" />
                  </svg>
                  <input
                    id="login-fullname"
                    type="text"
                    autoComplete="name"
                    placeholder="Enter your full name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    onBlur={() => setTouched((prev) => ({ ...prev, name: true }))}
                  />
                </div>
                {nameInvalid && <p className="field-error">Please enter your full name.</p>}
              </div>
            )}

            <div className="field-group">
              <label htmlFor="login-email">Email address</label>
              <div className={`field-control${emailInvalid ? ' invalid' : ''}`}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <rect x="3" y="5" width="18" height="14" rx="3" />
                  <path d="m4 7 8 6 8-6" />
                </svg>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  placeholder="Enter your email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onBlur={() => setTouched((prev) => ({ ...prev, email: true }))}
                />
              </div>
              {emailInvalid && <p className="field-error">Please enter a valid email address.</p>}
            </div>

            {mode !== 'forgot' && (
              <div className="field-group">
                <div className="flex items-center justify-between mb-[7px]">
                  <label htmlFor="login-password" className="!mb-0">
                    Password
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-[11px] font-semibold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] hover:underline"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className={`field-control${passwordInvalid ? ' invalid' : ''}`}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <rect x="4" y="10" width="16" height="11" rx="3" />
                    <path d="M8 10V7a4 4 0 0 1 8 0v3" />
                  </svg>
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    placeholder={mode === 'register' ? 'Minimum 6 characters' : 'Enter your password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onBlur={() => setTouched((prev) => ({ ...prev, password: true }))}
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((prev) => !prev)}
                  >
                    {showPassword ? (
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                        <path d="m3 3 18 18M10.6 10.7a2 2 0 0 0 2.7 2.7M9.9 5.2A10.8 10.8 0 0 1 12 5c6 0 9.5 7 9.5 7a15 15 0 0 1-2.1 2.8M6.1 6.1C3.7 7.8 2.5 12 2.5 12s3.5 7 9.5 7a9.8 9.8 0 0 0 3-.5" />
                      </svg>
                    ) : (
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                        <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" />
                        <circle cx="12" cy="12" r="2.5" />
                      </svg>
                    )}
                  </button>
                </div>
                {passwordInvalid && (
                  <p className="field-error">
                    {mode === 'register'
                      ? 'Password must be at least 6 characters.'
                      : 'Password is required.'}
                  </p>
                )}
              </div>
            )}

            {mode === 'register' && (
              <div className="field-group">
                <label htmlFor="login-confirm-password">Confirm Password</label>
                <div className={`field-control${confirmInvalid ? ' invalid' : ''}`}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <path d="M12 3 5 6v5c0 4.6 2.8 7.8 7 10 4.2-2.2 7-5.4 7-10V6l-7-3Z" />
                    <path d="m9 12 2 2 4-4" />
                  </svg>
                  <input
                    id="login-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="Re-enter your password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    onBlur={() => setTouched((prev) => ({ ...prev, confirm: true }))}
                  />
                </div>
                {confirmInvalid && <p className="field-error">Passwords do not match.</p>}
              </div>
            )}

            <button
              className="login-submit"
              type="submit"
              disabled={submitBusy || googleBusy}
            >
              {submitBusy ? (
                <span className="submit-spinner" aria-hidden="true" />
              ) : (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
                  <path d="m10 17 5-5-5-5M15 12H3" />
                </svg>
              )}
              <span>
                {mode === 'register'
                  ? submitBusy
                    ? 'Creating account...'
                    : 'Create Account'
                  : mode === 'forgot'
                  ? submitBusy
                    ? 'Sending link...'
                    : 'Send Reset Link'
                  : submitBusy
                  ? 'Signing in...'
                  : 'Sign In'}
              </span>
            </button>
          </form>

          {displayError && <p className="server-error">{displayError}</p>}
          {successMsg && <p className="server-success">{successMsg}</p>}

          <div className="login-benefits">
            <div>
              <span>⚡</span>
              <strong>Fast</strong>
              <small>Instant access</small>
            </div>
            <div>
              <span>✓</span>
              <strong>Secure</strong>
              <small>Safe login</small>
            </div>
            <div>
              <span>♥</span>
              <strong>Trusted</strong>
              <small>Easy &amp; reliable</small>
            </div>
          </div>

          <div className="privacy-note">
            <span>✓</span>
            <div>
              <strong>Your data is safe</strong>
              <small>Secure authentication protects your account.</small>
            </div>
          </div>

          {mode === 'login' && (
            <p className="register-note">
              New user to {storeName}?{' '}
              <button type="button" onClick={() => switchMode('register')}>
                Create an account
              </button>
            </p>
          )}
          {mode === 'register' && (
            <p className="register-note">
              Already have an account?{' '}
              <button type="button" onClick={() => switchMode('login')}>
                Sign in here
              </button>
            </p>
          )}
          {mode === 'forgot' && (
            <p className="register-note">
              Remembered your password?{' '}
              <button type="button" onClick={() => switchMode('login')}>
                Back to Sign In
              </button>
            </p>
          )}
        </div>

        <p className="login-footer-note">
          Secure login · Stay connected with {storeName}
        </p>
      </section>
    </main>
  );
};
