import { useState } from 'react';
import {
  ArrowLeft,
  Building2,
  ChefHat,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Globe,
  KeyRound,
  Lock,
  LogOut,
  ShieldCheck,
  ShoppingCart,
  User,
  Users,
} from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import { HERO_IMAGE_URL } from '../data/starterWorkbook';
import { usernameFromEmail } from '../firebase';
import type { AppView } from '../types';

interface OperationsLoginGateProps {
  onBackToStorefront: (view: AppView) => void;
}

const FIREBASE_AUTH_PROVIDERS_URL =
  'https://console.firebase.google.com/project/gen-lang-client-0192170363/authentication/providers';
const FIREBASE_AUTH_SETTINGS_URL =
  'https://console.firebase.google.com/project/gen-lang-client-0192170363/authentication/settings';

export function OperationsLoginGate({ onBackToStorefront }: OperationsLoginGateProps) {
  const { user, authReady, authChecking, settings, signIn, signInWithPassword, signOut } = useRestaurant();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | undefined>(undefined);

  const needsAuthProviderSetup =
    errorCode === 'auth/operation-not-allowed' ||
    errorCode === 'auth/configuration-not-found' ||
    errorCode === 'auth/admin-restricted-operation';

  const isCredentialMismatch =
    errorCode === 'auth/invalid-credential' ||
    errorCode === 'auth/wrong-password' ||
    errorCode === 'auth/user-not-found';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setErrorCode(undefined);
    if (!username.trim() || !password) {
      setErrorMsg('Enter both username and password.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await signInWithPassword(username, password);
      if (!res.ok) {
        setErrorMsg(res.error || 'Invalid username or password.');
        setErrorCode(res.code);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setErrorCode(undefined);
    setGoogleLoading(true);
    try {
      const res = await signIn();
      if (!res.ok) {
        setErrorMsg(res.error || 'Google sign-in failed.');
        setErrorCode(res.code);
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8F7] text-[#121A16] grid lg:grid-cols-12">
      {/* Left Brand & Module Overview Panel */}
      <div className="lg:col-span-7 bg-[#064E3B] text-white p-8 sm:p-12 lg:p-16 flex flex-col justify-between relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-15 bg-cover bg-center"
          style={{ backgroundImage: `url(${HERO_IMAGE_URL})` }}
          aria-hidden="true"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#064E3B]/95 via-[#064E3B]/90 to-[#022C22]/95" aria-hidden="true" />

        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-white/10 border border-white/20 flex items-center justify-center">
              <Building2 className="w-5 h-5 text-[#6EE7B7]" />
            </div>
            <div>
              <p className="font-display font-bold text-lg leading-tight">{settings.restaurantName}</p>
              <p className="text-[11px] text-[#A7F3D0] tracking-wide uppercase">Operations Console</p>
            </div>
          </div>

          <button
            onClick={() => onBackToStorefront('storefront')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D1FAE5] hover:text-white transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Storefront
          </button>
        </div>

        <div className="relative z-10 my-12 max-w-xl space-y-6">
          <h1 className="font-display text-3xl sm:text-4xl font-bold leading-tight tracking-tight">
            One secured workspace for your entire organization.
          </h1>
          <p className="text-sm sm:text-base text-[#D1FAE5] leading-relaxed">
            Sign in with your assigned staff username and password to manage sales invoices, supplier purchase orders,
            customer CRM, live Excel workbooks, kitchen displays, accounting P&amp;L, and your public storefront.
          </p>

          <div className="grid sm:grid-cols-2 gap-3 pt-2 text-xs text-[#ECFDF5]">
            {[
              { icon: ShoppingCart, label: 'Purchases, GRN & Inventory Sync' },
              { icon: Users, label: 'Customers CRM & Supplier Payables' },
              { icon: Globe, label: 'Visual Frontpage Builder' },
              { icon: ChefHat, label: 'POS, Kitchen Display & Voice Alerts' },
              { icon: FileSpreadsheet, label: '22-Sheet Live Excel Workbook' },
              { icon: ShieldCheck, label: 'Role-Based Staff Permissions' },
            ].map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.label}
                  className="flex items-center gap-2.5 p-3 rounded-lg bg-white/10 border border-white/10"
                >
                  <Icon className="w-4 h-4 text-[#6EE7B7] shrink-0" />
                  <span className="font-medium">{feat.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="relative z-10 text-xs text-[#A7F3D0] flex flex-wrap items-center justify-between gap-2 pt-4 border-t border-white/15">
          <span>{settings.address}</span>
          <button
            onClick={() => onBackToStorefront('saas_pricing')}
            className="text-white underline underline-offset-4 font-semibold hover:text-[#6EE7B7] cursor-pointer"
          >
            Start 14-Day Free Trial (NPR Pricing)
          </button>
        </div>
      </div>

      {/* Right Authentication Card */}
      <div className="lg:col-span-5 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md bg-white border border-[#DCE3DF] rounded-2xl p-8 space-y-6">
          <div className="space-y-2">
            <div className="w-11 h-11 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] flex items-center justify-center text-[#047857]">
              <Lock className="w-5 h-5" />
            </div>
            <h2 className="font-display text-2xl font-bold text-[#121A16]">
              {!authReady || authChecking
                ? 'Checking access...'
                : user
                  ? 'Staff Access Pending'
                  : 'Operations Sign-In'}
            </h2>
            <p className="text-sm text-[#4B5B54] leading-relaxed">
              {!authReady || authChecking
                ? 'Please wait while we verify your organization credentials.'
                : user
                  ? 'Your account is signed in, but it does not have active staff permissions yet.'
                  : 'Enter your staff username and password to open the Operations Console.'}
            </p>
          </div>

          {!authReady || authChecking ? (
            <div className="h-12 rounded-lg bg-[#EFF4F1] animate-pulse" />
          ) : user ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-xs space-y-1">
                <p className="font-semibold text-[#92400E]">Signed in as</p>
                <p className="font-mono text-[#121A16] break-all">{usernameFromEmail(user.email)}</p>
                <p className="text-[11px] text-[#B45309]">
                  Verified: {user.emailVerified ? 'Yes' : 'No'} · SaaS Owner requires <strong>sahadev38@gmail.com</strong> (verified Google account).
                </p>
                <p className="text-[#92400E] pt-1">
                  अर्को Google account (<strong>sahadev38@gmail.com</strong>) बाट sign-in गर्नुहोस्, वा admin बाट <strong>Team &amp; Roles</strong> मा active गराउनुहोस्।
                </p>
              </div>
              <div className="flex flex-col gap-2.5">
                <button
                  onClick={() => void signOut()}
                  className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-lg border border-[#DCE3DF] bg-white text-sm font-medium text-[#121A16] hover:bg-[#F6F8F7] cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  Sign Out &amp; Switch Account
                </button>
                <button
                  onClick={() => onBackToStorefront('storefront')}
                  className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-lg bg-[#047857] text-white text-sm font-semibold hover:bg-[#065F46] cursor-pointer"
                >
                  Back to Online Storefront
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Primary Owner / SaaS Super-Admin Google Login */}
              <div className="p-4 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] space-y-2.5">
                <div className="text-xs space-y-0.5">
                  <p className="font-semibold text-[#065F46]">Owner &amp; SaaS Panel Login (Google)</p>
                  <p className="text-[11px] text-[#047857]">
                    SaaS Control Panel र Owner Setup को लागि तलको बटनबाट Google (<strong>sahadev38@gmail.com</strong>) sign-in गर्नुहोस्।
                  </p>
                </div>
                <button
                  type="button"
                  disabled={submitting || googleLoading}
                  onClick={() => void handleGoogleSignIn()}
                  className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-lg bg-[#047857] text-white text-sm font-semibold hover:bg-[#065F46] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  {googleLoading ? 'Opening Google...' : 'Continue with Google (Owner / SaaS)'}
                </button>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px] text-[#065F46]">
                  <a
                    href={typeof window !== 'undefined' ? window.location.href : '/'}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-semibold underline hover:text-[#022C22]"
                  >
                    Open in New Tab (Popup blocked?) <ExternalLink className="w-3 h-3" />
                  </a>
                  <a
                    href={FIREBASE_AUTH_SETTINGS_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="underline hover:text-[#022C22]"
                  >
                    Authorized Domains
                  </a>
                </div>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-medium">{errorMsg}</p>
                    {errorCode && (
                      <span className="font-mono text-[10px] text-[#B91C1C] shrink-0">{errorCode}</span>
                    )}
                  </div>
                  {(errorCode === 'auth/popup-blocked' ||
                    errorCode === 'auth/popup-closed-by-user' ||
                    errorCode === 'auth/cancelled-popup-request') && (
                    <div className="text-[#7F1D1D] space-y-1">
                      <p>
                        Preview iframe भित्र Google popup block भएको हुन सक्छ। नयाँ ट्याबमा खोलेर sign-in गर्नुहोस्:
                      </p>
                      <a
                        href={typeof window !== 'undefined' ? window.location.href : '/'}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-semibold underline hover:text-[#450A0A]"
                      >
                        Open App in New Tab <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  )}
                  {(needsAuthProviderSetup || errorCode === 'auth/unauthorized-domain') && (
                    <div className="text-[#7F1D1D] space-y-1">
                      <p>
                        Enable <strong>Google</strong> / <strong>Email-Password</strong> and add{' '}
                        <span className="font-mono">
                          {typeof window !== 'undefined' ? window.location.hostname : 'preview-domain'}
                        </span>{' '}
                        in Firebase Console &rarr; Authentication.
                      </p>
                      <div className="flex flex-wrap gap-3 pt-0.5">
                        <a
                          href={FIREBASE_AUTH_PROVIDERS_URL}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-semibold underline hover:text-[#450A0A]"
                        >
                          Sign-in Providers <ExternalLink className="w-3 h-3" />
                        </a>
                        <a
                          href={FIREBASE_AUTH_SETTINGS_URL}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-semibold underline hover:text-[#450A0A]"
                        >
                          Authorized Domains <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  )}
                  {isCredentialMismatch && (
                    <p className="text-[#7F1D1D]">
                      Staff username/password बाट SaaS Panel खुल्दैन। माथिको <strong>Continue with Google (Owner / SaaS)</strong> प्रयोग गर्नुहोस्, वा पहिले Team &amp; Roles मा staff account बनाउनुहोस्।
                    </p>
                  )}
                </div>
              )}

              <div className="relative py-1 flex items-center">
                <div className="flex-grow border-t border-[#DCE3DF]" />
                <span className="shrink mx-3 text-[10px] font-semibold uppercase tracking-wider text-[#6D7D76]">
                  Or Staff Username Login
                </span>
                <div className="flex-grow border-t border-[#DCE3DF]" />
              </div>

              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
                <div className="space-y-1">
                  <label htmlFor="ops-username" className="block text-xs font-medium text-[#4B5B54]">
                    Staff Username
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-[#6D7D76] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="ops-username"
                      type="text"
                      autoComplete="username"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="e.g. cashier1, kitchen1"
                      className="w-full h-10 pl-9 pr-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] text-sm text-[#121A16] focus:outline-none focus:border-[#047857] focus:bg-white transition-colors"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label htmlFor="ops-password" className="block text-xs font-medium text-[#4B5B54]">
                    Password
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-[#6D7D76] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="ops-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter staff password"
                      className="w-full h-10 pl-9 pr-10 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] text-sm text-[#121A16] focus:outline-none focus:border-[#047857] focus:bg-white transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="p-1.5 text-[#6D7D76] hover:text-[#121A16] absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting || googleLoading}
                  className="w-full h-10 inline-flex items-center justify-center gap-2 rounded-lg border border-[#DCE3DF] bg-white text-xs font-semibold text-[#121A16] hover:bg-[#F6F8F7] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" />
                  {submitting ? 'Signing in...' : 'Staff Sign In'}
                </button>
              </form>

              <div className="pt-2 border-t border-[#DCE3DF] grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onBackToStorefront('public_display')}
                  className="h-9 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] text-xs font-semibold text-[#047857] hover:bg-[#ECFDF5] cursor-pointer"
                >
                  TV Display Demo
                </button>
                <button
                  type="button"
                  onClick={() => onBackToStorefront('kiosk')}
                  className="h-9 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] text-xs font-semibold text-[#121A16] hover:bg-[#EFF4F1] cursor-pointer"
                >
                  Self-Order Kiosk
                </button>
              </div>

              <button
                type="button"
                onClick={() => onBackToStorefront('storefront')}
                className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-medium text-[#4B5B54] hover:text-[#121A16] pt-1 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Return to Customer Storefront
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
