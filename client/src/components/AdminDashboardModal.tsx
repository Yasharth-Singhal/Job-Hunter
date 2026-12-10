import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { X, ShieldCheck, Users, Award, Briefcase, FileText, RefreshCw, TrendingUp } from 'lucide-react';

interface AdminOverviewData {
  stats: {
    totalUsers: number;
    totalProfiles: number;
    totalApplications: number;
    totalInterviews: number;
    avgInterviewScore: number;
    avgTrustScore: number;
  };
  candidates: Array<{
    id: string;
    name: string;
    email: string;
    role: string;
    collegeName: string;
    experienceLevel: string;
    location: string;
    targetRoles: string[];
    skillsCount: number;
    profilesCount: number;
    applicationsCount: number;
    interviewsCount: number;
    avgInterviewScore: number | null;
    avgTrustScore: number | null;
    lastLoginAt: string;
  }>;
  topSkills: Array<{ name: string; count: number }>;
  topTargetRoles: Array<{ name: string; count: number }>;
}

interface AdminDashboardModalProps {
  onClose: () => void;
}

export const AdminDashboardModal: React.FC<AdminDashboardModalProps> = ({ onClose }) => {
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = async () => {
    setLoading(true);
    setError(null);
    try {
      const token = localStorage.getItem('jobhunter_auth_token');
      const res = await axios.get('/api/admin/overview', {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (res.data?.success) {
        setData(res.data);
      }
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to load admin overview');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-zinc-950/90 backdrop-blur-md">
      <div className="relative w-full max-w-5xl bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="p-5 border-b border-zinc-800 bg-zinc-900/90 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                <ShieldCheck className="w-3.5 h-3.5" /> ADMIN & PLACEMENT CELL CONSOLE
              </span>
            </div>
            <h2 className="text-lg font-bold text-white mt-1">
              Candidate Readiness, Proctoring Audits & Pipeline Analytics
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={loadOverview}
              disabled={loading}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-zinc-200 border border-zinc-700"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button onClick={onClose} className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto flex-1 space-y-6 text-xs">
          {loading ? (
            <div className="py-16 text-center text-zinc-400 flex items-center justify-center gap-2">
              <RefreshCw className="w-5 h-5 animate-spin text-emerald-400" />
              <span>Aggregating MongoDB candidate & placement metrics...</span>
            </div>
          ) : error ? (
            <div className="p-4 rounded-xl bg-red-950/30 border border-red-800/60 text-red-300">{error}</div>
          ) : data ? (
            <>
              {/* KPI Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800">
                  <div className="text-zinc-400 flex items-center justify-between mb-1">
                    <span>Candidates</span>
                    <Users className="w-3.5 h-3.5 text-emerald-400" />
                  </div>
                  <div className="text-xl font-bold text-white">{data.stats.totalUsers}</div>
                </div>
                <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800">
                  <div className="text-zinc-400 flex items-center justify-between mb-1">
                    <span>Resumes</span>
                    <FileText className="w-3.5 h-3.5 text-sky-400" />
                  </div>
                  <div className="text-xl font-bold text-white">{data.stats.totalProfiles}</div>
                </div>
                <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800">
                  <div className="text-zinc-400 flex items-center justify-between mb-1">
                    <span>Applications</span>
                    <Briefcase className="w-3.5 h-3.5 text-amber-400" />
                  </div>
                  <div className="text-xl font-bold text-white">{data.stats.totalApplications}</div>
                </div>
                <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800">
                  <div className="text-zinc-400 flex items-center justify-between mb-1">
                    <span>AI Interviews</span>
                    <Award className="w-3.5 h-3.5 text-purple-400" />
                  </div>
                  <div className="text-xl font-bold text-white">{data.stats.totalInterviews}</div>
                </div>
                <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800">
                  <div className="text-zinc-400 flex items-center justify-between mb-1">
                    <span>Avg Score</span>
                    <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
                  </div>
                  <div className="text-xl font-bold text-emerald-400">{data.stats.avgInterviewScore}/100</div>
                </div>
                <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800">
                  <div className="text-zinc-400 flex items-center justify-between mb-1">
                    <span>Avg Trust</span>
                    <ShieldCheck className="w-3.5 h-3.5 text-sky-400" />
                  </div>
                  <div className="text-xl font-bold text-sky-400">{data.stats.avgTrustScore}%</div>
                </div>
              </div>

              {/* Candidate Readiness Table */}
              <div className="rounded-xl border border-zinc-800 bg-zinc-950 overflow-hidden">
                <div className="px-4 py-3 border-b border-zinc-800 font-bold text-zinc-200 uppercase tracking-wider text-[11px]">
                  Registered Candidates & Readiness Leaderboard
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-zinc-800 text-[11px] text-zinc-400 bg-zinc-900/50">
                        <th className="p-3">Candidate</th>
                        <th className="p-3">College & Location</th>
                        <th className="p-3">Level & Target Track</th>
                        <th className="p-3">Skills</th>
                        <th className="p-3">Apps</th>
                        <th className="p-3">AI Interview</th>
                        <th className="p-3">Trust</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/70">
                      {data.candidates.map((c) => (
                        <tr key={c.id} className="hover:bg-zinc-900/40">
                          <td className="p-3">
                            <div className="font-semibold text-white flex items-center gap-1.5">
                              <span>{c.name}</span>
                              {c.role === 'admin' && (
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 uppercase">
                                  Admin
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-zinc-500 font-mono">{c.email}</div>
                          </td>
                          <td className="p-3 text-zinc-300">
                            <div>{c.collegeName}</div>
                            <div className="text-[11px] text-zinc-500">{c.location}</div>
                          </td>
                          <td className="p-3">
                            <div className="text-zinc-200 font-medium">{c.experienceLevel}</div>
                            <div className="text-[11px] text-zinc-400 truncate max-w-[180px]">
                              {c.targetRoles.join(', ') || '—'}
                            </div>
                          </td>
                          <td className="p-3 font-mono text-zinc-300">{c.skillsCount}</td>
                          <td className="p-3 font-mono text-zinc-300">{c.applicationsCount}</td>
                          <td className="p-3 font-mono">
                            {c.avgInterviewScore !== null ? (
                              <span className="text-emerald-400 font-bold">
                                {c.avgInterviewScore}/100 ({c.interviewsCount})
                              </span>
                            ) : (
                              <span className="text-zinc-500">None</span>
                            )}
                          </td>
                          <td className="p-3 font-mono">
                            {c.avgTrustScore !== null ? (
                              <span className={c.avgTrustScore >= 85 ? 'text-sky-400 font-bold' : 'text-amber-400 font-bold'}>
                                {c.avgTrustScore}%
                              </span>
                            ) : (
                              <span className="text-zinc-500">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Top Skills & Target Roles */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2.5">
                  <div className="font-bold text-zinc-200 uppercase tracking-wider text-[11px]">
                    Top Verified Skills Across Candidates
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {data.topSkills.map(s => (
                      <span key={s.name} className="px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300 font-mono text-[11px]">
                        {s.name} <b className="text-emerald-400">({s.count})</b>
                      </span>
                    ))}
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2.5">
                  <div className="font-bold text-zinc-200 uppercase tracking-wider text-[11px]">
                    Trending Target Career Tracks
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {data.topTargetRoles.map(r => (
                      <span key={r.name} className="px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300 font-mono text-[11px]">
                        {r.name} <b className="text-sky-400">({r.count})</b>
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};
