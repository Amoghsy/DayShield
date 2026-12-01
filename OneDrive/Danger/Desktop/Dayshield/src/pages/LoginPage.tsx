import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BoxesHoverBackground } from '../components/BoxesHoverBackground';
import { Shield3DStage } from '../components/Shield3DStage';
import { useDayShield } from '../context/DayShieldContext';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { signIn } = useDayShield();
  const [email, setEmail] = useState('alex.mercer@nexus.ai');
  const [password, setPassword] = useState('••••••••••••');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  const handleSignIn = (e: React.FormEvent) => {
    e.preventDefault();
    signIn(email);
    navigate('/');
  };

  const handleDemo = () => {
    signIn('demo.operator@nexus.ai');
    navigate('/');
  };

  return (
    <div className="flex flex-col w-full relative">
      <BoxesHoverBackground />
      <section className="relative z-10 w-full min-h-[calc(100vh-80px)] px-margin-mobile lg:px-margin py-space-md lg:py-space-lg flex items-center overflow-hidden">
        <div className="absolute -top-24 -left-24 w-96 h-96 rounded-full bg-primary/10 blur-3xl pointer-events-none" />
        <div className="absolute top-1/3 right-0 w-96 h-96 rounded-full bg-tertiary/10 blur-3xl pointer-events-none" />

        <div className="w-full max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-gutter lg:gap-space-xl items-center relative z-10">
          {/* Left Auth & Hero Column */}
          <div className="lg:col-span-6 flex flex-col gap-space-md">
            <div className="flex flex-col gap-space-xs">
              <div className="inline-flex items-center gap-space-sm self-start px-space-md py-space-xs rounded-full bg-surface-container-low">
                <span className="w-2 h-2 rounded-full bg-tertiary animate-pulse" />
                <span className="font-label-mono-sm text-label-mono-sm text-tertiary uppercase">
                  AI Commute Intelligence &amp; Schedule Recovery
                </span>
              </div>

              <div className="flex items-baseline gap-space-md mt-space-xs">
                <span className="font-headline-md text-headline-md font-semibold text-on-surface tracking-tight">
                  DayShield
                </span>
                <span className="font-label-mono-sm text-label-mono-sm text-outline">
                  v2.4 // NODE-IN
                </span>
              </div>

              <h1 className="font-display-hero-mobile lg:font-headline-lg text-display-hero-mobile lg:text-[42px] lg:leading-[48px] font-bold text-on-surface tracking-tight">
                Protect your important commitments.
              </h1>

              <p className="font-body-md text-body-md text-on-surface-variant max-w-xl">
                Recover your day before one delay changes everything. Predictive transit telemetry
                and automated calendar shielding built for high-stakes schedules.
              </p>
            </div>

            <div className="w-full max-w-lg rounded-xl bg-surface-container/65 backdrop-blur-xl p-space-lg relative overflow-hidden shadow-[0_0_32px_rgba(160,120,255,0.35),0_0_12px_rgba(123,208,255,0.3)]">
              <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-tertiary/5 pointer-events-none" />

              <form onSubmit={handleSignIn} className="relative z-10 flex flex-col gap-space-sm">
                <div className="flex items-center justify-between mb-space-xs">
                  <span className="font-headline-sm text-headline-sm text-on-surface">
                    Command Access
                  </span>
                  <span className="font-label-mono-sm text-label-mono-sm text-primary">
                    TLS 1.3 ENCRYPTED
                  </span>
                </div>

                <div className="flex flex-col gap-space-xs">
                  <label
                    htmlFor="email"
                    className="font-label-mono-sm text-label-mono-sm text-on-surface-variant uppercase"
                  >
                    Work Email
                  </label>
                  <div className="relative flex items-center">
                    <span className="material-symbols-outlined text-outline text-[18px] absolute left-3.5 pointer-events-none">
                      mail
                    </span>
                    <input
                      id="email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="alex.mercer@nexus.ai"
                      className="w-full h-10 pl-10 pr-4 rounded-lg bg-surface-container-low text-on-surface placeholder:text-outline font-body-md text-body-md focus:outline-none focus:bg-surface-container-high transition-colors"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-space-xs">
                  <label
                    htmlFor="password"
                    className="font-label-mono-sm text-label-mono-sm text-on-surface-variant uppercase"
                  >
                    Password
                  </label>
                  <div className="relative flex items-center">
                    <span className="material-symbols-outlined text-outline text-[18px] absolute left-3.5 pointer-events-none">
                      lock
                    </span>
                    <input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="w-full h-10 pl-10 pr-11 rounded-lg bg-surface-container-low text-on-surface placeholder:text-outline font-body-md text-body-md focus:outline-none focus:bg-surface-container-high transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label="Toggle password visibility"
                      className="absolute right-3 text-on-surface-variant hover:text-primary transition-colors flex items-center justify-center"
                    >
                      <span className="material-symbols-outlined text-[20px]">
                        {showPassword ? 'visibility_off' : 'visibility'}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-space-xs">
                  <label className="inline-flex items-center gap-space-sm cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="w-4 h-4 rounded bg-surface-container-low accent-primary cursor-pointer"
                    />
                    <span className="font-body-sm text-body-sm text-on-surface-variant">
                      Remember me
                    </span>
                  </label>
                  <button
                    type="button"
                    onClick={handleDemo}
                    className="font-body-sm text-body-sm text-primary hover:text-primary-fixed transition-colors"
                  >
                    Forgot password?
                  </button>
                </div>

                <div className="flex flex-col gap-space-sm pt-space-xs">
                  <button
                    type="submit"
                    className="w-full h-10 rounded-lg bg-primary-container text-on-primary-container hover:bg-primary hover:text-on-primary font-body-md text-body-md font-medium shadow-lg transition-all flex items-center justify-center gap-space-sm cursor-pointer"
                  >
                    <span>Sign In</span>
                    <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleDemo}
                    className="w-full h-10 rounded-lg bg-surface-container-high text-on-surface hover:bg-surface-bright font-body-md text-body-md font-medium transition-all flex items-center justify-center gap-space-sm cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-tertiary text-[18px]">
                      play_circle
                    </span>
                    <span>Continue to Demo</span>
                  </button>
                </div>

                <div className="flex items-center justify-center gap-space-md pt-space-xs">
                  <a
                    href="#privacy"
                    onClick={(e) => e.preventDefault()}
                    className="font-label-mono-sm text-label-mono-sm text-outline hover:text-on-surface-variant transition-colors"
                  >
                    Privacy Policy
                  </a>
                  <span className="w-1 h-1 rounded-full bg-outline-variant" />
                  <a
                    href="#terms"
                    onClick={(e) => e.preventDefault()}
                    className="font-label-mono-sm text-label-mono-sm text-outline hover:text-on-surface-variant transition-colors"
                  >
                    Terms of Service
                  </a>
                </div>
              </form>
            </div>
          </div>

          {/* Right 3D Interactive Shield Stage */}
          <div className="lg:col-span-6 flex flex-col items-center justify-center">
            <Shield3DStage />
          </div>
        </div>
      </section>
    </div>
  );
};
