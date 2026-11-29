import React, { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, LogIn, User } from 'lucide-react';
import { toast } from 'sonner';
import { BmkgLogo } from '@/src/components/brand/BmkgLogo';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent } from '@/src/components/ui/card';
import { Input, Label } from '@/src/components/ui/input';
import { useAuth } from '@/src/context/AuthContext';
import { formatWibFullDate, formatWibTime } from '@/src/lib/utils';

export function LoginPage() {
  const { isAuthenticated, login } = useAuth();
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!username.trim() || !password.trim()) {
      setErrorMsg('Mohon lengkapi username dan password.');
      return;
    }

    setSubmitting(true);
    try {
      await login(username, password);
      toast.success('Berhasil masuk ke sistem aerologi.');
      navigate('/dashboard', { replace: true });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal masuk ke sistem.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (userVal: string, passVal: string) => {
    setUsername(userVal);
    setPassword(passVal);
    setErrorMsg(null);
  };

  return (
    <div className="min-h-screen flex flex-col bg-cloud-subtle">
      {/* Top Bar BMKG tipis */}
      <div className="bg-[#EAF4FF] border-b border-[#0057B8]/10 text-[#12304A]">
        <div className="mx-auto max-w-6xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 px-4 sm:px-6 py-2 text-xs font-medium">
          <span className="font-semibold">{formatWibFullDate(now)}</span>
          <span className="font-mono tabular-nums font-semibold text-[#0057B8]">
            <span className="font-sans font-medium text-[#12304A]">
              Standar Waktu Indonesia:{' '}
            </span>
            {formatWibTime(now)}
          </span>
        </div>
      </div>

      {/* Konten Login */}
      <div className="flex-1 flex flex-col items-center justify-center px-4 py-10">
        <div className="w-full max-w-[460px] space-y-6">
          {/* Identitas BMKG */}
          <div className="flex flex-col items-center text-center space-y-3">
            <BmkgLogo className="h-16 w-16" />
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#64748B]">
                Badan Meteorologi Klimatologi dan Geofisika
              </p>
              <h1 className="text-lg sm:text-xl font-extrabold uppercase tracking-wide text-[#12304A]">
                STASIUN METEOROLOGI MINANGKABAU
              </h1>
              <p className="text-sm font-semibold text-[#0057B8]">
                Sistem Informasi Monitoring Aerologi
              </p>
            </div>
          </div>

          <Card>
            <CardContent className="p-6 sm:p-8 space-y-5">
              <div className="space-y-1">
                <h2 className="text-base font-bold text-[#12304A]">
                  Masuk ke Sistem Operasional
                </h2>
                <p className="text-xs text-[#64748B]">
                  Gunakan akun terdaftar untuk mengakses pemantauan RASON, PIBAL, dan Data Mining.
                </p>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-xl border border-[#DC2626]/25 bg-[#DC2626]/8 px-3.5 py-2.5 text-xs font-medium text-[#B91C1C]"
                >
                  {errorMsg}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="login-username">Username</Label>
                  <div className="relative">
                    <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]" />
                    <Input
                      id="login-username"
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Masukkan username"
                      className="pl-10"
                      autoComplete="username"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="login-password">Password</Label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]" />
                    <Input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Masukkan password"
                      className="pl-10 pr-10"
                      autoComplete="current-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#12304A] cursor-pointer"
                      aria-label={
                        showPassword ? 'Sembunyikan password' : 'Lihat password'
                      }
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <Button
                  type="submit"
                  className="w-full h-11 font-bold tracking-wider"
                  disabled={submitting}
                >
                  <LogIn className="h-4 w-4" />
                  <span>{submitting ? 'MEMPROSES...' : 'MASUK'}</span>
                </Button>
              </form>

              {/* Akun Demo */}
              <div className="pt-3 border-t border-[#E2E8F0] space-y-2.5">
                <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#64748B]">
                  Akses Cepat Akun Demo
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => fillDemo('admin', 'admin123')}
                    className="rounded-xl border border-[#E2E8F0] bg-[#F5FAFF] px-3 py-2 text-left hover:border-[#0057B8]/50 hover:bg-[#EAF4FF]/60 transition-colors cursor-pointer"
                  >
                    <p className="text-xs font-bold text-[#12304A]">Admin</p>
                    <p className="text-[11px] font-mono text-[#64748B]">
                      admin / admin123
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => fillDemo('teknisi', 'teknisi123')}
                    className="rounded-xl border border-[#E2E8F0] bg-[#F5FAFF] px-3 py-2 text-left hover:border-[#0057B8]/50 hover:bg-[#EAF4FF]/60 transition-colors cursor-pointer"
                  >
                    <p className="text-xs font-bold text-[#12304A]">Teknisi</p>
                    <p className="text-[11px] font-mono text-[#64748B]">
                      teknisi / teknisi123
                    </p>
                  </button>
                </div>
              </div>
            </CardContent>
          </Card>

          <footer className="text-center space-y-1">
            <p className="text-xs text-[#64748B]">
              Stasiun Meteorologi Kelas II Minangkabau · Padang Pariaman
            </p>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#64748B]/80">
              DATA DEMO
            </p>
          </footer>
        </div>
      </div>
    </div>
  );
}
