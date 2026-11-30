import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Database,
  FileSpreadsheet,
  FileText,
  Filter,
  GitBranch,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Radio,
  Radar,
  Settings,
  Sliders,
  Sparkles,
  Upload,
  Users,
  Wind,
  X,
} from 'lucide-react';
import { BmkgLogo } from '@/src/components/brand/BmkgLogo';
import { Button } from '@/src/components/ui/button';
import { useAuth } from '@/src/context/AuthContext';
import { cn, formatWibFullDate, formatWibTime } from '@/src/lib/utils';
import { UserRole } from '@/src/types/aerologi';

interface NavChild {
  label: string;
  to: string;
  icon: React.ReactNode;
  roles: UserRole[];
}

interface NavGroup {
  id: string;
  label: string;
  icon: React.ReactNode;
  to?: string;
  roles: UserRole[];
  children?: NavChild[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    id: 'dashboard',
    label: 'DASHBOARD',
    to: '/dashboard',
    icon: <LayoutDashboard className="h-4 w-4 shrink-0" />,
    roles: ['ADMIN', 'TEKNISI'],
  },
  {
    id: 'monitoring',
    label: 'MONITORING',
    icon: <Radar className="h-4 w-4 shrink-0" />,
    roles: ['ADMIN', 'TEKNISI'],
    children: [
      {
        label: 'RASON',
        to: '/monitoring/rason',
        icon: <Radio className="h-4 w-4 shrink-0" />,
        roles: ['ADMIN', 'TEKNISI'],
      },
      {
        label: 'PIBAL',
        to: '/monitoring/pibal',
        icon: <Wind className="h-4 w-4 shrink-0" />,
        roles: ['ADMIN', 'TEKNISI'],
      },
      {
        label: 'Status Monitoring',
        to: '/monitoring/status',
        icon: <Activity className="h-4 w-4 shrink-0" />,
        roles: ['ADMIN'],
      },
    ],
  },
  {
    id: 'data',
    label: 'DATA PENGAMATAN',
    icon: <Database className="h-4 w-4 shrink-0" />,
    roles: ['ADMIN', 'TEKNISI'],
    children: [
      {
        label: 'Data RASON',
        to: '/data/rason',
        icon: <FileSpreadsheet className="h-4 w-4 shrink-0" />,
        roles: ['ADMIN', 'TEKNISI'],
      },
      {
        label: 'Data PIBAL',
        to: '/data/pibal',
        icon: <FileSpreadsheet className="h-4 w-4 shrink-0" />,
        roles: ['ADMIN', 'TEKNISI'],
      },
      {
        label: 'Import Excel',
        to: '/data/import',
        icon: <Upload className="h-4 w-4 shrink-0" />,
        roles: ['ADMIN', 'TEKNISI'],
      },
    ],
  },
  {
    id: 'grafik',
    label: 'GRAFIK',
    to: '/grafik',
    icon: <BarChart3 className="h-4 w-4 shrink-0" />,
    roles: ['ADMIN', 'TEKNISI'],
  },
  {
    id: 'mining',
    label: 'DATA MINING',
    icon: <Cpu className="h-4 w-4 shrink-0" />,
    roles: ['ADMIN'],
    children: [
      {
        label: 'Preprocessing',
        to: '/data-mining/preprocessing',
        icon: <Filter className="h-4 w-4 shrink-0" />,
        roles: ['ADMIN'],
      },
      {
        label: 'EDA',
        to: '/data-mining/eda',
        icon: <BarChart3 className="h-4 w-4 shrink-0" />,
        roles: ['ADMIN'],
      },
      {
        label: 'Feature Engineering',
        to: '/data-mining/feature-engineering',
        icon: <Sliders className="h-4 w-4 shrink-0" />,
        roles: ['ADMIN'],
      },
      {
        label: 'Feature Selection',
        to: '/data-mining/feature-selection',
        icon: <GitBranch className="h-4 w-4 shrink-0" />,
        roles: ['ADMIN'],
      },
      {
        label: 'K-Means Clustering',
        to: '/data-mining/kmeans',
        icon: <Sparkles className="h-4 w-4 shrink-0" />,
        roles: ['ADMIN'],
      },
      {
        label: 'Hasil Clustering',
        to: '/data-mining/hasil',
        icon: <BarChart3 className="h-4 w-4 shrink-0" />,
        roles: ['ADMIN'],
      },
    ],
  },
  {
    id: 'laporan',
    label: 'LAPORAN',
    icon: <FileText className="h-4 w-4 shrink-0" />,
    roles: ['ADMIN', 'TEKNISI'],
    children: [
      {
        label: 'Pusat Laporan',
        to: '/laporan',
        icon: <FileText className="h-4 w-4 shrink-0" />,
        roles: ['ADMIN', 'TEKNISI'],
      },
      {
        label: 'Laporan RASON',
        to: '/laporan/rason',
        icon: <FileText className="h-4 w-4 shrink-0" />,
        roles: ['ADMIN', 'TEKNISI'],
      },
      {
        label: 'Laporan PIBAL',
        to: '/laporan/pibal',
        icon: <FileText className="h-4 w-4 shrink-0" />,
        roles: ['ADMIN', 'TEKNISI'],
      },
      {
        label: 'Laporan Pibal & Rason',
        to: '/laporan/gabungan',
        icon: <FileText className="h-4 w-4 shrink-0" />,
        roles: ['ADMIN', 'TEKNISI'],
      },
      {
        label: 'Rekap Ketinggian',
        to: '/laporan/rekap-ketinggian',
        icon: <BarChart3 className="h-4 w-4 shrink-0" />,
        roles: ['ADMIN', 'TEKNISI'],
      },
      {
        label: 'Laporan Data Mining',
        to: '/laporan/data-mining',
        icon: <FileText className="h-4 w-4 shrink-0" />,
        roles: ['ADMIN'],
      },
    ],
  },
  {
    id: 'riwayat',
    label: 'RIWAYAT AKTIVITAS',
    to: '/riwayat',
    icon: <History className="h-4 w-4 shrink-0" />,
    roles: ['ADMIN', 'TEKNISI'],
  },
  {
    id: 'pengguna',
    label: 'MANAJEMEN PENGGUNA',
    to: '/pengguna',
    icon: <Users className="h-4 w-4 shrink-0" />,
    roles: ['ADMIN'],
  },
  {
    id: 'pengaturan',
    label: 'PENGATURAN',
    to: '/pengaturan',
    icon: <Settings className="h-4 w-4 shrink-0" />,
    roles: ['ADMIN', 'TEKNISI'],
  },
];

export function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [now, setNow] = useState<Date>(() => new Date());
  const [tabletExpanded, setTabletExpanded] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    monitoring: true,
    data: true,
    mining: true,
    laporan: true,
  });

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  const role: UserRole = user?.role ?? 'TEKNISI';

  const visibleGroups = NAV_GROUPS.filter((g) => g.roles.includes(role)).map(
    (g) => ({
      ...g,
      children: g.children?.filter((c) => c.roles.includes(role)),
    })
  );

  const toggleGroup = (id: string) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen flex flex-col bg-cloud-subtle text-[#1E293B]">
      {/* TOP BAR TIPIS #EAF4FF */}
      <div className="no-print bg-[#EAF4FF] border-b border-[#0057B8]/10 text-[#12304A]">
        <div className="mx-auto flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 px-4 sm:px-6 py-2 text-xs font-medium">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-[#12304A]">
              {formatWibFullDate(now)}
            </span>
          </div>
          <div className="flex items-center gap-1.5 font-mono tabular-nums text-[#0057B8] font-semibold">
            <span className="font-sans font-medium text-[#12304A]">
              Standar Waktu Indonesia:
            </span>
            <span>{formatWibTime(now)}</span>
          </div>
        </div>
      </div>

      {/* HEADER PUTIH DENGAN BAYANGAN TIPIS */}
      <header className="no-print sticky top-0 z-30 bg-white border-b border-[#E2E8F0] shadow-[0_2px_10px_rgba(18,48,74,0.05)]">
        <div className="flex items-center justify-between gap-4 px-4 sm:px-6 h-[72px]">
          {/* Kiri: Logo + Identitas Instansi */}
          <div className="flex items-center gap-3 min-w-0">
            <BmkgLogo className="h-10 w-10 sm:h-11 sm:w-11 shrink-0" />
            <div className="min-w-0 leading-tight">
              <p className="text-[11px] sm:text-xs font-medium text-[#64748B] truncate">
                Badan Meteorologi Klimatologi dan Geofisika
              </p>
              <p className="text-xs sm:text-sm md:text-base font-extrabold uppercase tracking-wide text-[#12304A] truncate">
                STASIUN METEOROLOGI MINANGKABAU
              </p>
            </div>
          </div>

          {/* Kanan Desktop/Tablet: Info Pengguna & Logout */}
          <div className="hidden md:flex items-center gap-4 shrink-0">
            <div className="text-right leading-tight">
              <p className="text-sm font-bold text-[#12304A]">
                {user?.nama ?? 'Pengguna'}
              </p>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#0057B8]">
                {user?.role ?? 'TEKNISI'}
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={handleLogout}
              className="border-[#E2E8F0] text-[#DC2626] hover:bg-[#DC2626]/5 hover:text-[#B91C1C] hover:border-[#DC2626]/30"
            >
              <LogOut className="h-4 w-4" />
              <span>Logout</span>
            </Button>
          </div>

          {/* Kanan Mobile: Tombol Hamburger abu muda membulat -> X */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#F5F7FA] border border-[#E2E8F0] text-[#12304A] hover:bg-[#EAF4FF] transition-colors cursor-pointer"
            aria-label={mobileMenuOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </button>
        </div>

        {/* MOBILE DRAWER VERTICAL MENU DENGAN CARET DROPDOWN */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[#E2E8F0] bg-white max-h-[calc(100vh-120px)] overflow-y-auto px-4 py-4 space-y-2 shadow-lg">
            <div className="flex items-center justify-between rounded-2xl bg-[#F5FAFF] border border-[#E2E8F0] px-4 py-3 mb-3">
              <div>
                <p className="text-sm font-bold text-[#12304A]">{user?.nama}</p>
                <p className="text-xs font-semibold text-[#0057B8] uppercase">
                  {user?.role}
                </p>
              </div>
              <span className="text-xs font-mono text-[#64748B]">
                UTC Ref
              </span>
            </div>

            {visibleGroups.map((group) => {
              if (group.to) {
                return (
                  <NavLink
                    key={group.id}
                    to={group.to}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-bold transition-colors',
                        isActive
                          ? 'bg-[#0057B8] text-white'
                          : 'text-[#12304A] hover:bg-[#EAF4FF]'
                      )
                    }
                  >
                    {group.icon}
                    <span>{group.label}</span>
                  </NavLink>
                );
              }

              const isOpen = openGroups[group.id] ?? true;
              return (
                <div
                  key={group.id}
                  className="rounded-xl border border-[#E2E8F0]/80 bg-[#F5FAFF]/40 overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.id)}
                    className="flex w-full items-center justify-between px-4 py-3 text-sm font-bold text-[#12304A] hover:bg-[#EAF4FF]/60 cursor-pointer"
                  >
                    <span className="flex items-center gap-3">
                      {group.icon}
                      <span>{group.label}</span>
                    </span>
                    <ChevronDown
                      className={cn(
                        'h-4 w-4 text-[#64748B] transition-transform duration-150',
                        isOpen ? 'rotate-180' : ''
                      )}
                    />
                  </button>
                  {isOpen && group.children && (
                    <div className="border-t border-[#E2E8F0]/70 bg-white px-2 py-2 space-y-1">
                      {group.children.map((child) => (
                        <NavLink
                          key={child.to}
                          to={child.to}
                          className={({ isActive }) =>
                            cn(
                              'flex items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-medium transition-colors',
                              isActive
                                ? 'bg-[#EAF4FF] text-[#0057B8] font-semibold'
                                : 'text-[#64748B] hover:bg-[#F5F7FA] hover:text-[#12304A]'
                            )
                          }
                        >
                          {child.icon}
                          <span>{child.label}</span>
                        </NavLink>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            <div className="pt-2">
              <Button
                variant="destructive"
                className="w-full justify-center"
                onClick={handleLogout}
              >
                <LogOut className="h-4 w-4" />
                <span>LOGOUT</span>
              </Button>
            </div>
          </div>
        )}
      </header>

      {/* BODY: SIDEBAR + KONTEN */}
      <div className="flex-1 flex min-w-0">
        {/* SIDEBAR: Desktop penuh (lg:w-[268px]), Tablet collapsed (md:w-[76px] atau diperluas) */}
        <aside
          className={cn(
            'no-print hidden md:flex flex-col shrink-0 bg-white border-r border-[#E2E8F0] transition-all duration-200',
            tabletExpanded ? 'w-[268px]' : 'md:w-[76px] lg:w-[268px]'
          )}
        >
          {/* Tombol toggle lebar khusus Tablet */}
          <div className="flex lg:hidden items-center justify-end p-2 border-b border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => setTabletExpanded((prev) => !prev)}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#EAF4FF] hover:text-[#0057B8] cursor-pointer"
              title={tabletExpanded ? 'Ciutkan Sidebar' : 'Perluas Sidebar'}
            >
              {tabletExpanded ? (
                <ChevronLeft className="h-4 w-4" />
              ) : (
                <ChevronRight className="h-4 w-4" />
              )}
            </button>
          </div>

          <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1.5">
            {visibleGroups.map((group) => {
              const showText = tabletExpanded;
              if (group.to) {
                return (
                  <NavLink
                    key={group.id}
                    to={group.to}
                    title={group.label}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-bold tracking-wide transition-colors whitespace-nowrap',
                        isActive
                          ? 'bg-[#0057B8] text-white shadow-xs'
                          : 'text-[#12304A] hover:bg-[#EAF4FF] hover:text-[#0057B8]'
                      )
                    }
                  >
                    {group.icon}
                    <span
                      className={cn(
                        'truncate',
                        showText ? 'inline' : 'hidden lg:inline'
                      )}
                    >
                      {group.label}
                    </span>
                  </NavLink>
                );
              }

              const isOpen = openGroups[group.id] ?? true;

              return (
                <div key={group.id} className="pt-2">
                  {/* Header Grup (tampil penuh di desktop/tablet-expanded) */}
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.id)}
                    title={group.label}
                    className={cn(
                      'flex w-full items-center justify-between rounded-xl px-3 py-2 text-[11px] font-extrabold uppercase tracking-[0.09em] text-[#64748B] hover:text-[#12304A] cursor-pointer',
                      !showText && 'justify-center lg:justify-between'
                    )}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      {group.icon}
                      <span
                        className={cn(
                          'truncate',
                          showText ? 'inline' : 'hidden lg:inline'
                        )}
                      >
                        {group.label}
                      </span>
                    </span>
                    <ChevronDown
                      className={cn(
                        'h-3.5 w-3.5 shrink-0 transition-transform duration-150',
                        isOpen ? 'rotate-180' : '',
                        showText ? 'inline' : 'hidden lg:inline'
                      )}
                    />
                  </button>

                  {(isOpen || !showText) && group.children && (
                    <div
                      className={cn(
                        'mt-1 space-y-0.5',
                        showText ? 'pl-2' : 'lg:pl-2',
                        !isOpen && 'hidden lg:hidden'
                      )}
                    >
                      {group.children.map((child) => (
                        <NavLink
                          key={child.to}
                          to={child.to}
                          title={child.label}
                          className={({ isActive }) =>
                            cn(
                              'flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-medium transition-colors whitespace-nowrap',
                              isActive
                                ? 'bg-[#EAF4FF] text-[#0057B8] font-bold'
                                : 'text-[#64748B] hover:bg-[#F5F7FA] hover:text-[#12304A]',
                              !showText && 'justify-center lg:justify-start'
                            )
                          }
                        >
                          {child.icon}
                          <span
                            className={cn(
                              'truncate',
                              showText ? 'inline' : 'hidden lg:inline'
                            )}
                          >
                            {child.label}
                          </span>
                        </NavLink>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>

          {/* Tombol Logout Sidebar Bawah */}
          <div className="border-t border-[#E2E8F0] p-3">
            <button
              type="button"
              onClick={handleLogout}
              title="Logout"
              className={cn(
                'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-bold tracking-wide text-[#DC2626] hover:bg-[#DC2626]/10 transition-colors cursor-pointer whitespace-nowrap',
                !tabletExpanded && 'justify-center lg:justify-start'
              )}
            >
              <LogOut className="h-4 w-4 shrink-0" />
              <span
                className={cn(
                  tabletExpanded ? 'inline' : 'hidden lg:inline'
                )}
              >
                LOGOUT
              </span>
            </button>
          </div>
        </aside>

        {/* AREA KONTEN UTAMA */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-[1320px]">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
