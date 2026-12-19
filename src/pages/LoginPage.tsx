import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Eye,
  EyeOff,
  UserRound,
  Lock,
  Fingerprint,
  ShieldCheck,
  ArrowRight,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BrandLogo } from '../components/common/BrandLogo';
import { Modal } from '../components/common/Modal';
import { PWAInstallButton } from '../components/common/PWAInstallButton';
import {
  GoldOrnamentDivider,
  LoginBuildingWatermark,
  SplashBottomWave,
} from '../components/mobile/MobileIllustrations';

export const LoginPage: React.FC = () => {
  const { loginAdmin, loginMember, db, notify } = useApp();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'member' | 'admin'>('member');
  const [showSplash, setShowSplash] = useState(false);

  // Member credentials
  const [memberId, setMemberId] = useState('RP-MEM-1001');
  const [memberPassword, setMemberPassword] = useState('member123');

  // Admin credentials
  const [email, setEmail] = useState('admin@radhapyaari.com');
  const [adminPassword, setAdminPassword] = useState('admin123');

  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);

  const handleMemberSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    // Allow logging in with either Member ID or linked Savings Account Number
    let resolvedId = memberId.trim();
    const matchedAccount = db.savingsAccounts.find(
      (a) => a.accountNumber.toUpperCase() === resolvedId.toUpperCase()
    );
    if (matchedAccount) {
      resolvedId = matchedAccount.memberId;
    }

    window.setTimeout(() => {
      const res = loginMember(resolvedId, memberPassword);
      if (res.ok) {
        notify(
          res.firstTime
            ? 'First-time login detected. You may update your password.'
            : 'Welcome back to Radha Pyaari.'
        );
        navigate('/mobilebanking', {
          replace: true,
          state: { firstTimeLogin: res.firstTime, showSplashOnce: true },
        });
      } else {
        setError(res.error || 'Authentication failed.');
      }
      setLoading(false);
    }, 150);
  };

  const handleAdminSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    window.setTimeout(() => {
      const res = loginAdmin(email, adminPassword);
      if (res.ok) {
        notify('Welcome back, Administrator.');
        navigate('/admin', { replace: true });
      } else {
        setError(res.error || 'Authentication failed.');
      }
      setLoading(false);
    }, 150);
  };

  const handleBiometricDemo = () => {
    notify('Biometric login is simulated in this browser prototype. Use Member ID & PIN.', 'info');
  };

  // Optional Splash Screen view matching Reference Screen 1
  if (showSplash) {
    return (
      <div
        onClick={() => setShowSplash(false)}
        className="min-h-screen bg-[#F2ECE0] flex items-center justify-center md:p-6 cursor-pointer"
      >
        <div className="w-full md:max-w-[420px] min-h-screen md:min-h-[800px] bg-[#FAF6ED] md:rounded-[34px] md:border md:border-[#E5DCC7] md:shadow-2xl flex flex-col justify-between overflow-hidden relative">
          <div className="flex-1 flex flex-col items-center justify-center px-8 pt-12 pb-4 text-center">
            <img
              src="/assets/aistudio/IMG-20261213-WA0004_6e7cb0c8.jpg"
              alt="Radha Pyaari logo"
              referrerPolicy="no-referrer"
              className="w-60 h-60 object-contain mix-blend-multiply"
            />
            <p className="text-[13px] tracking-[0.22em] font-semibold text-[#112C48] mt-1">
              URBAN CO-OPERATIVE
            </p>
            <p className="text-[13px] tracking-[0.22em] font-semibold text-[#112C48] mt-0.5">
              CREDIT SOCIETY
            </p>
            <GoldOrnamentDivider className="w-36 h-4 mt-4" />
            <p className="text-[11px] text-[#8C6D2E] mt-8">Tap anywhere to continue to login</p>
          </div>
          <SplashBottomWave />
        </div>
      </div>
    );
  }

  // Exact Reference Screen 2 for Member Login
  if (mode === 'member') {
    return (
      <div className="min-h-screen bg-[#F2ECE0] flex items-center justify-center md:p-6">
        <div className="w-full md:max-w-[420px] min-h-screen md:min-h-[800px] bg-[#FAF6ED] md:rounded-[34px] md:border md:border-[#E5DCC7] md:shadow-2xl flex flex-col justify-between overflow-hidden relative">
          {/* Top quiet switcher */}
          <div className="px-5 pt-4 flex items-center justify-between text-[11px]">
            <button
              type="button"
              onClick={() => setShowSplash(true)}
              className="text-[#8C6D2E] hover:text-[#112C48] font-medium"
            >
              Welcome Screen
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('admin');
                setError('');
              }}
              className="text-[#5C6B7C] hover:text-[#112C48] font-medium"
            >
              Admin ERP Login →
            </button>
          </div>

          {/* Center Form Body matching Reference Screen 2 */}
          <div className="px-7 pt-2 pb-4 flex flex-col items-center flex-1 justify-center">
            <img
              src="/assets/aistudio/IMG-20261213-WA0004_6e7cb0c8.jpg"
              alt="Radha Pyaari logo"
              referrerPolicy="no-referrer"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = 'none';
              }}
              className="w-40 h-40 object-contain mix-blend-multiply"
            />
            <p className="text-[10.5px] tracking-[0.18em] font-semibold text-[#112C48] -mt-1 text-center leading-tight">
              URBAN CO-OPERATIVE
              <br />
              CREDIT SOCIETY
            </p>

            <h1 className="font-serif-heading text-[26px] font-bold text-[#112C48] mt-5 leading-tight">
              Welcome Back
            </h1>
            <p className="text-[13px] text-[#5C6B7C] mt-1 mb-6">
              Login to access your account
            </p>

            <form onSubmit={handleMemberSubmit} className="w-full space-y-3.5">
              {/* Member ID / Account Number Input */}
              <div className="relative">
                <UserRound className="w-[18px] h-[18px] text-[#B99A55] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="member-id"
                  type="text"
                  required
                  value={memberId}
                  onChange={(e) => setMemberId(e.target.value)}
                  placeholder="Member ID / Account Number"
                  className="w-full pl-11 pr-4 py-3 text-[13.5px] bg-white border border-[#DED6C3] rounded-xl text-[#112C48] placeholder:text-[#8E96A0] shadow-[0_1px_3px_rgba(17,44,72,0.04)] focus:outline-none focus:border-[#B99A55] focus:ring-1 focus:ring-[#B99A55]"
                />
              </div>

              {/* Login PIN Input */}
              <div className="relative">
                <Lock className="w-[18px] h-[18px] text-[#B99A55] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="member-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={memberPassword}
                  onChange={(e) => setMemberPassword(e.target.value)}
                  placeholder="Login PIN"
                  className="w-full pl-11 pr-11 py-3 text-[13.5px] bg-white border border-[#DED6C3] rounded-xl text-[#112C48] placeholder:text-[#8E96A0] shadow-[0_1px_3px_rgba(17,44,72,0.04)] focus:outline-none focus:border-[#B99A55] focus:ring-1 focus:ring-[#B99A55]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  aria-label={showPassword ? 'Hide PIN' : 'Show PIN'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#4E5D6D] hover:text-[#112C48]"
                >
                  {showPassword ? (
                    <EyeOff className="w-[18px] h-[18px]" />
                  ) : (
                    <Eye className="w-[18px] h-[18px]" />
                  )}
                </button>
              </div>

              <div className="flex items-center justify-between text-[12px] pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setMemberId('RP-MEM-1001');
                    setMemberPassword('member123');
                  }}
                  className="text-[#8E96A0] hover:text-[#112C48]"
                >
                  Demo: RP-MEM-1001
                </button>
                <button
                  type="button"
                  onClick={() => setForgotOpen(true)}
                  className="font-semibold text-[#A88235] hover:text-[#112C48]"
                >
                  Forgot PIN?
                </button>
              </div>

              {error && (
                <div className="px-3.5 py-2.5 bg-[#FEF2F2] border border-[#DC2626]/30 rounded-xl text-xs text-[#991B1B]">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 mt-1 text-[15px] font-semibold text-white bg-gradient-to-b from-[#1A3E63] to-[#0E2640] hover:from-[#1F4873] hover:to-[#112D4C] rounded-xl shadow-[0_6px_14px_rgba(17,44,72,0.22)] transition-all active:scale-[0.99] disabled:opacity-60"
              >
                {loading ? 'Signing in…' : 'Login'}
              </button>
            </form>

            {/* Biometrics Row */}
            <button
              type="button"
              onClick={handleBiometricDemo}
              className="mt-5 inline-flex items-center gap-2.5 text-[13px] font-medium text-[#112C48] hover:text-[#A88235] transition-colors"
            >
              <Fingerprint className="w-7 h-7 text-[#112C48]" strokeWidth={1.6} />
              <span>Login with Biometrics</span>
            </button>

            <div className="mt-4">
              <PWAInstallButton variant="compact" />
            </div>
          </div>

          {/* Heritage Building Watermark */}
          <LoginBuildingWatermark />
        </div>

        <Modal
          open={forgotOpen}
          onClose={() => setForgotOpen(false)}
          title="Forgot Login PIN?"
          size="sm"
        >
          <p className="text-sm text-[#3F4E5F] leading-relaxed">
            For security, Member Login PINs are reset in person at the{' '}
            <strong>{db.settings.societyName}</strong> branch ({db.settings.contactPhone}).
          </p>
          <p className="text-xs text-[#8C6D2E] mt-3 font-mono bg-[#FAF6ED] border border-[#E5DCC7] rounded-lg p-3">
            Demo member login: RP-MEM-1001 · member123
          </p>
        </Modal>
      </div>
    );
  }

  // Admin ERP Login Panel
  return (
    <div className="min-h-screen bg-[#F8F6EF] flex items-stretch">
      <div className="hidden lg:flex lg:w-[46%] bg-[#172E47] text-[#F8F6EF] flex-col justify-between p-12 border-r border-[#102236]">
        <div className="flex items-center gap-3.5">
          <BrandLogo size="md" />
          <div>
            <p className="font-serif-heading text-lg font-semibold text-white leading-tight">
              Radha Pyaari
            </p>
            <p className="text-xs text-[#C7D0DB]">Urban Co-operative Credit Society</p>
          </div>
        </div>
        <div className="my-auto py-8 max-w-md">
          <div className="mb-8 inline-block bg-white p-3 rounded-md border border-[#B99A55]/60">
            <img
              src="/assets/aistudio/IMG-20261213-WA0004_6e7cb0c8.jpg"
              alt="Radha Pyaari emblem"
              referrerPolicy="no-referrer"
              className="w-36 h-36 object-contain"
            />
          </div>
          <h1 className="font-serif-heading text-3xl font-semibold text-white leading-snug text-balance">
            Branch management & member stewardship.
          </h1>
          <p className="mt-4 text-sm text-[#C7D0DB] leading-relaxed">
            Unified ERP portal for managing members, savings accounts, Daily Savings / Mini
            Deposits (MD), Fixed Deposits (FD), and Recurring Deposits (RD).
          </p>
        </div>
        <p className="text-xs text-[#A3B1C2] flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#B99A55] shrink-0" />
          <span>Prototype demonstration · Synthetic data stored locally</span>
        </p>
      </div>

      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          <div className="bg-white border border-[#E2DAC6] rounded-md p-7 sm:p-8 shadow-sm">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="font-serif-heading text-2xl font-semibold text-[#172E47]">
                  Admin ERP
                </h2>
                <p className="text-sm text-[#5C6B7C] mt-0.5">
                  Sign in with administrator credentials.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMode('member');
                  setError('');
                }}
                className="text-xs font-medium text-[#8C6D2E] hover:text-[#172E47] whitespace-nowrap"
              >
                ← Member Login
              </button>
            </div>

            <form onSubmit={handleAdminSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#172E47] mb-1.5">
                  Administrator Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D8D1C0] rounded text-[#172E47] focus:outline-none focus:border-[#172E47]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#172E47] mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 pr-10 text-sm bg-white border border-[#D8D1C0] rounded text-[#172E47] focus:outline-none focus:border-[#172E47]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((p) => !p)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#5C6B7C]"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="p-3 bg-[#FEF2F2] border border-[#DC2626]/30 rounded text-xs text-[#991B1B]">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#172E47] hover:bg-[#1E3A5A] rounded transition-colors"
              >
                <span>{loading ? 'Signing in…' : 'Sign in to Admin ERP'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            <div className="mt-6 pt-5 border-t border-[#ECE7D8] flex items-center justify-between text-xs text-[#172E47] bg-[#F8F6EF] border border-[#E2DAC6] rounded px-3 py-2">
              <span className="font-mono text-[11px] truncate">
                admin@radhapyaari.com · admin123
              </span>
              <button
                type="button"
                onClick={() => {
                  setEmail('admin@radhapyaari.com');
                  setAdminPassword('admin123');
                }}
                className="text-[#8C6D2E] font-medium shrink-0 ml-2"
              >
                Fill
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
