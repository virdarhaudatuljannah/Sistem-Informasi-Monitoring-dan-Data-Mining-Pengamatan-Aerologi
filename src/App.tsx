/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import { RouteGuard } from '@/src/components/auth/RouteGuard';
import { AppShell } from '@/src/components/layout/AppShell';
import { AuthProvider } from '@/src/context/AuthContext';
import { DashboardPage } from '@/src/pages/DashboardPage';
import { DataPibalPage } from '@/src/pages/DataPibalPage';
import { DataRasonPage } from '@/src/pages/DataRasonPage';
import { GrafikPage } from '@/src/pages/GrafikPage';
import { ImportExcelPage } from '@/src/pages/ImportExcelPage';
import { LaporanHubPage } from '@/src/pages/LaporanHubPage';
import { LaporanPage } from '@/src/pages/LaporanPage';
import { LoginPage } from '@/src/pages/LoginPage';
import { ManajemenPenggunaPage } from '@/src/pages/ManajemenPenggunaPage';
import { MonitoringPibalPage } from '@/src/pages/MonitoringPibalPage';
import { MonitoringRasonPage } from '@/src/pages/MonitoringRasonPage';
import { MonitoringStatusPage } from '@/src/pages/MonitoringStatusPage';
import { PengaturanPage } from '@/src/pages/PengaturanPage';
import { RekapKetinggianPage } from '@/src/pages/RekapKetinggianPage';
import { RiwayatAktivitasPage } from '@/src/pages/RiwayatAktivitasPage';
import { EdaPage } from '@/src/pages/mining/EdaPage';
import { FeatureEngineeringPage } from '@/src/pages/mining/FeatureEngineeringPage';
import { FeatureSelectionPage } from '@/src/pages/mining/FeatureSelectionPage';
import { HasilClusteringPage } from '@/src/pages/mining/HasilClusteringPage';
import { KMeansPage } from '@/src/pages/mining/KMeansPage';
import { PreprocessingPage } from '@/src/pages/mining/PreprocessingPage';

export default function App() {
  return (
    <AuthProvider>
      <Toaster position="top-right" richColors />
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          <Route
            element={
              <RouteGuard allowedRoles={['ADMIN', 'TEKNISI']}>
                <AppShell />
              </RouteGuard>
            }
          >
            <Route path="/dashboard" element={<DashboardPage />} />

            {/* MONITORING */}
            <Route path="/monitoring/rason" element={<MonitoringRasonPage />} />
            <Route path="/monitoring/pibal" element={<MonitoringPibalPage />} />
            <Route
              path="/monitoring/status"
              element={
                <RouteGuard allowedRoles={['ADMIN']}>
                  <MonitoringStatusPage />
                </RouteGuard>
              }
            />

            {/* DATA PENGAMATAN */}
            <Route path="/data/rason" element={<DataRasonPage />} />
            <Route path="/data/pibal" element={<DataPibalPage />} />
            <Route path="/data/import" element={<ImportExcelPage />} />
            <Route path="/grafik" element={<GrafikPage />} />

            {/* DATA MINING (ADMIN ONLY) */}
            <Route
              path="/data-mining/preprocessing"
              element={
                <RouteGuard allowedRoles={['ADMIN']}>
                  <PreprocessingPage />
                </RouteGuard>
              }
            />
            <Route
              path="/data-mining/eda"
              element={
                <RouteGuard allowedRoles={['ADMIN']}>
                  <EdaPage />
                </RouteGuard>
              }
            />
            <Route
              path="/data-mining/feature-engineering"
              element={
                <RouteGuard allowedRoles={['ADMIN']}>
                  <FeatureEngineeringPage />
                </RouteGuard>
              }
            />
            <Route
              path="/data-mining/feature-selection"
              element={
                <RouteGuard allowedRoles={['ADMIN']}>
                  <FeatureSelectionPage />
                </RouteGuard>
              }
            />
            <Route
              path="/data-mining/kmeans"
              element={
                <RouteGuard allowedRoles={['ADMIN']}>
                  <KMeansPage />
                </RouteGuard>
              }
            />
            <Route
              path="/data-mining/hasil"
              element={
                <RouteGuard allowedRoles={['ADMIN']}>
                  <HasilClusteringPage />
                </RouteGuard>
              }
            />

            {/* LAPORAN */}
            <Route path="/laporan" element={<LaporanHubPage />} />
            <Route
              path="/laporan/rason"
              element={<LaporanPage mode="rason" />}
            />
            <Route
              path="/laporan/pibal"
              element={<LaporanPage mode="pibal" />}
            />
            <Route
              path="/laporan/gabungan"
              element={<LaporanPage mode="gabungan" />}
            />
            <Route
              path="/laporan/rekap-ketinggian"
              element={<RekapKetinggianPage />}
            />
            <Route
              path="/laporan/data-mining"
              element={
                <RouteGuard allowedRoles={['ADMIN']}>
                  <LaporanPage mode="data-mining" />
                </RouteGuard>
              }
            />

            {/* RIWAYAT & ADMINISTRASI */}
            <Route path="/riwayat" element={<RiwayatAktivitasPage />} />
            <Route
              path="/pengguna"
              element={
                <RouteGuard allowedRoles={['ADMIN']}>
                  <ManajemenPenggunaPage />
                </RouteGuard>
              }
            />
            <Route path="/pengaturan" element={<PengaturanPage />} />
          </Route>

          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
