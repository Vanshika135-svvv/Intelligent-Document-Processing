import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { redirectAfterAuth } from '../utils/authRedirect';

const API_BASE = process.env.REACT_APP_API_URL || 'http://localhost:5000';

const ROLES = [
  {
    id: 'merchant',
    label: 'Merchant',
    description: 'Scan bills, track receipts & run RAG Q&A'
  },
  {
    id: 'admin',
    label: 'Admin',
    description: 'Manage users, approvals & audit logs'
  }
];

const AuthPage = ({ defaultMode = 'login' }) => {
  const navigate = useNavigate();
  const location = useLocation();

  const deriveLoginMode = (pathname, modeProp) => {
    if (pathname?.endsWith('/signup')) return false;
    if (pathname?.endsWith('/login')) return true;
    return modeProp !== 'signup';
  };

  const [isLogin, setIsLogin] = useState(() =>
    deriveLoginMode(location.pathname, defaultMode)
  );
  const [role, setRole] = useState('merchant');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setIsLogin(deriveLoginMode(location.pathname, defaultMode));
    setError('');
  }, [defaultMode, location.pathname, location.search]);

  const handleToggleMode = () => {
    const nextIsLogin = !isLogin;
    setIsLogin(nextIsLogin);
    setError('');

    const targetAuthPath = nextIsLogin ? '/login' : '/signup';
    if (location.pathname !== targetAuthPath) {
      navigate(`${targetAuthPath}${location.search || ''}`, {
        state: location.state,
        replace: true
      });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const endpoint = isLogin ? '/api/auth/login' : '/api/auth/register';
      const payload = isLogin
        ? { email, password, role }
        : { name, email, password, role };

      const res = await fetch(`${API_BASE}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.message || 'Authentication failed.');
        setLoading(false);
        return;
      }

      const resolvedRole = (data.user?.role || role).toLowerCase();

      if (isLogin && data.user?.role && data.user.role.toLowerCase() !== role) {
        setError(`This account is registered as "${data.user.role}". Please select the matching role.`);
        setLoading(false);
        return;
      }

      if (data.token) {
        localStorage.setItem('idp_token', data.token);
      }

      const storedUser = {
        ...(data.user || { name, email }),
        role: resolvedRole
      };
      localStorage.setItem('idp_user', JSON.stringify(storedUser));
      localStorage.setItem('idp_role', resolvedRole);

      redirectAfterAuth(navigate, location, resolvedRole);
    } catch {
      setError(`Cannot reach server at ${API_BASE}. Make sure Express is running.`);
    } finally {
      setLoading(false);
    }
  };

  const activeRoleMeta = ROLES.find((r) => r.id === role) || ROLES[0];

  return (
    <div className="relative min-h-screen bg-slate-950 text-slate-100 font-sans selection:bg-indigo-500 selection:text-white flex items-center justify-center p-6 overflow-hidden">
      {/* Animated Gen-Z Dev Background */}
      <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
        <div
          className="absolute inset-0 animate-dev-grid opacity-70"
          style={{
            maskImage: 'radial-gradient(ellipse at center, black 35%, transparent 80%)',
            WebkitMaskImage: 'radial-gradient(ellipse at center, black 35%, transparent 80%)'
          }}
        />
        <div className="absolute -top-24 -left-24 w-96 h-96 bg-indigo-600/25 rounded-full blur-[110px] animate-blob" />
        <div className="absolute top-1/3 -right-24 w-[28rem] h-[28rem] bg-cyan-500/20 rounded-full blur-[120px] animate-blob-delayed" />
        <div className="absolute -bottom-32 left-1/3 w-96 h-96 bg-fuchsia-600/20 rounded-full blur-[120px] animate-blob-slow" />
      </div>

      {/* High-Contrast Auth Card */}
      <div className="relative z-10 w-full max-w-md bg-gradient-to-br from-cyan-950/45 via-slate-900/90 to-purple-950/45 border border-slate-800/90 backdrop-blur-xl p-8 rounded-2xl shadow-2xl">
        <div className="text-center mb-6">
          <h2 className="text-3xl font-bold text-white tracking-tight">
            {isLogin ? 'Welcome back' : 'Create an account'}
          </h2>
          <p className="text-slate-300 mt-2 text-sm">Team Aegis AI - Document Intelligence</p>
        </div>

        {error && (
          <div className="mb-4 px-4 py-2.5 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Role Selector */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-sm font-medium text-slate-200">
                {isLogin ? 'Sign in as' : 'Select Role'}
              </label>
              <span className="text-xs text-indigo-300 font-medium capitalize">
                {activeRoleMeta.label} Mode
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 p-1 rounded-xl bg-slate-950/90 border border-slate-800">
              {ROLES.map((item) => {
                const active = role === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setRole(item.id);
                      setError('');
                    }}
                    className={`py-2 px-3 rounded-lg text-sm font-semibold transition flex items-center justify-center gap-2 ${
                      active
                        ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                        : 'text-slate-400 hover:text-white hover:bg-slate-900/80'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        active ? 'bg-emerald-300' : 'bg-slate-600'
                      }`}
                    />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-slate-400 mt-1.5">{activeRoleMeta.description}</p>
          </div>

          {!isLogin && (
            <div>
              <label className="block text-sm font-medium text-slate-200 mb-1">
                Full Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-4 py-2.5 rounded-lg bg-stone-50 text-slate-900 placeholder:text-slate-500 border border-stone-300 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition"
                placeholder="John Doe"
              />
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-200 mb-1">
              Email Address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-4 py-2.5 rounded-lg bg-stone-50 text-slate-900 placeholder:text-slate-500 border border-stone-300 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition"
              placeholder="you@example.com"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-200 mb-1">
              Password
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-4 py-2.5 rounded-lg bg-stone-50 text-slate-900 placeholder:text-slate-500 border border-stone-300 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition"
              placeholder="••••••••"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-indigo-600 text-white font-semibold py-3 rounded-lg hover:bg-indigo-500 disabled:opacity-60 transition shadow-lg shadow-indigo-600/30"
          >
            {loading
              ? 'Please wait...'
              : isLogin
              ? `Sign In as ${activeRoleMeta.label}`
              : `Sign Up as ${activeRoleMeta.label}`}
          </button>
        </form>

        <div className="mt-6 text-center text-sm text-slate-300">
          {isLogin ? "Don't have an account? " : 'Already have an account? '}
          <button
            type="button"
            onClick={handleToggleMode}
            className="text-indigo-400 hover:text-indigo-300 font-semibold hover:underline"
          >
            {isLogin ? 'Sign up now' : 'Log in instead'}
          </button>
        </div>

        <div className="mt-4 text-center">
          <Link to="/" className="text-xs text-slate-400 hover:text-slate-200 transition">
            Back to Home
          </Link>
        </div>
      </div>
    </div>
  );
};

export default AuthPage;