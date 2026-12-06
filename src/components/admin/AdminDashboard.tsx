'use client';

import React from 'react';
import { ShieldCheck, HardDrive, Files, Users, Database, Layers, CheckCircle2, Zap } from 'lucide-react';

export const AdminDashboard: React.FC = () => {
  const [stats, setStats] = React.useState<any>(null);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    fetch('/api/admin/stats')
      .then((res) => res.json())
      .then((data) => {
        setStats(data.stats);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="p-8 text-center text-slate-400 text-sm">Loading admin metrics...</div>;
  }

  const formatSize = (bytes: number) => {
    if (!bytes) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return (
    <div className="p-6 space-y-8 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center border border-amber-500/30">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-white">System Admin & Storage Metrics</h1>
            <p className="text-xs text-slate-400">Observability, deduplication efficiency, and cluster health</p>
          </div>
        </div>
        <div className="px-3 py-1.5 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-xs font-semibold text-emerald-400 flex items-center gap-1.5">
          <CheckCircle2 className="w-4 h-4" />
          <span>System Healthy</span>
        </div>
      </div>

      {/* Metrics Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-2">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium">
            <span>Total Registered Users</span>
            <Users className="w-4 h-4 text-indigo-400" />
          </div>
          <p className="text-2xl font-black text-white">{stats?.totalUsers || 0}</p>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-2">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium">
            <span>Logical Files Stored</span>
            <Files className="w-4 h-4 text-violet-400" />
          </div>
          <p className="text-2xl font-black text-white">{stats?.totalFiles || 0}</p>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-2">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium">
            <span>Unique Physical Objects</span>
            <Layers className="w-4 h-4 text-cyan-400" />
          </div>
          <p className="text-2xl font-black text-white">{stats?.totalPhysicalObjects || 0}</p>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-2">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium">
            <span>Active Storage Adapter</span>
            <Database className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-lg font-bold text-white uppercase">{stats?.providerType || 'LOCAL'}</p>
        </div>
      </div>

      {/* Deduplication Efficiency Panel */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Zap className="w-5 h-5 text-indigo-400" />
          <h3 className="font-bold text-base text-white">Content-Addressable Storage Deduplication</h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2">
          <div className="space-y-1">
            <p className="text-xs text-slate-400">Total User Logical Size</p>
            <p className="text-xl font-bold text-white">{formatSize(stats?.logicalBytes || 0)}</p>
          </div>
          <div className="space-y-1">
            <p className="text-xs text-slate-400">Actual Physical Cloud Storage</p>
            <p className="text-xl font-bold text-emerald-400">{formatSize(stats?.physicalBytes || 0)}</p>
          </div>
          <div className="space-y-1">
            <p className="text-xs text-slate-400">Storage Saved via Deduplication</p>
            <p className="text-xl font-bold text-indigo-400">{formatSize(stats?.savedDeduplicationBytes || 0)}</p>
          </div>
        </div>
      </div>
    </div>
  );
};
