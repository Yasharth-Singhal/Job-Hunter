import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { X, Award, ShieldCheck, Clock, RefreshCw, ChevronDown, ChevronUp, AlertTriangle } from 'lucide-react';

interface InterviewSession {
  _id: string;
  jobTitle: string;
  company: string;
  candidateName: string;
  avgScore: number;
  trustScore: number;
  proctorLogs: Array<{ timestamp: string; type: string; message: string }>;
  qaResults: Array<{ question: string; type: string; candidateAnswer: string; score?: number; feedback?: string; recommendation?: string }>;
  createdAt: string;
}

interface InterviewHistoryModalProps {
  onClose: () => void;
}

export const InterviewHistoryModal: React.FC<InterviewHistoryModalProps> = ({ onClose }) => {
  const [sessions, setSessions] = useState<InterviewSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    const fetchHistory = async () => {
      try {
        const token = localStorage.getItem('jobhunter_auth_token');
        const res = await axios.get('/api/interview/history', {
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        });
        if (res.data?.success) {
          setSessions(res.data.sessions || []);
        }
      } catch (err) {
        console.error('Failed to load interview history:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchHistory();
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/85 backdrop-blur-md">
      <div className="relative w-full max-w-3xl bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="p-5 border-b border-zinc-800 flex items-center justify-between bg-zinc-900/90">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Award className="w-5 h-5 text-emerald-400" />
              <span>Proctored Interview History & Scorecards</span>
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Review your past AI interview evaluations, spoken transcripts, and proctoring integrity ratings.
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex-1 space-y-3 text-xs">
          {loading ? (
            <div className="py-12 text-center text-zinc-400 flex items-center justify-center gap-2">
              <RefreshCw className="w-4 h-4 animate-spin text-emerald-400" />
              <span>Loading saved interview sessions...</span>
            </div>
          ) : sessions.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-zinc-800 rounded-xl bg-zinc-950/50 space-y-2">
              <Award className="w-8 h-8 text-zinc-600 mx-auto" />
              <p className="text-zinc-300 font-semibold">No proctored interviews recorded yet</p>
              <p className="text-zinc-500">Launch an AI Proctored Interview on any job card to save your first scorecard.</p>
            </div>
          ) : (
            sessions.map((s) => {
              const isExpanded = expandedId === s._id;
              return (
                <div key={s._id} className="rounded-xl bg-zinc-950 border border-zinc-800 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : s._id)}
                    className="w-full p-4 flex flex-wrap items-center justify-between gap-3 text-left hover:bg-zinc-900/60 transition-colors"
                  >
                    <div>
                      <div className="font-bold text-white text-sm">{s.jobTitle}</div>
                      <div className="text-zinc-400 flex items-center gap-2 mt-0.5">
                        <span className="text-emerald-400 font-semibold">{s.company}</span>
                        <span>•</span>
                        <span className="flex items-center gap-1 font-mono text-[11px]">
                          <Clock className="w-3 h-3" /> {new Date(s.createdAt).toLocaleString()}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 font-mono">
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 font-bold">
                        Score: {s.avgScore}/100
                      </span>
                      <span className={`px-2.5 py-1 rounded-lg border font-bold flex items-center gap-1 ${s.trustScore >= 85 ? 'bg-sky-500/10 text-sky-300 border-sky-500/30' : 'bg-amber-500/10 text-amber-300 border-amber-500/30'}`}>
                        <ShieldCheck className="w-3.5 h-3.5" /> {s.trustScore}%
                      </span>
                      {isExpanded ? <ChevronUp className="w-4 h-4 text-zinc-400" /> : <ChevronDown className="w-4 h-4 text-zinc-400" />}
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="p-4 border-t border-zinc-800 bg-zinc-900/30 space-y-3">
                      {s.proctorLogs && s.proctorLogs.length > 0 && (
                        <div className="p-2.5 rounded-lg bg-amber-950/20 border border-amber-800/40 text-amber-300 text-[11px] space-y-1">
                          <div className="font-bold flex items-center gap-1">
                            <AlertTriangle className="w-3.5 h-3.5" /> Proctoring Alerts ({s.proctorLogs.length})
                          </div>
                          {s.proctorLogs.slice(0, 5).map((log, i) => (
                            <div key={i} className="font-mono text-[10px]">[{log.timestamp}] {log.message}</div>
                          ))}
                        </div>
                      )}

                      <div className="space-y-2">
                        {(s.qaResults || []).map((qa, i) => (
                          <div key={i} className="p-3 rounded-lg bg-zinc-950 border border-zinc-800/80 space-y-1">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-zinc-200">Q{i + 1}: {qa.type}</span>
                              {qa.score !== undefined && (
                                <span className="font-mono text-emerald-400 font-bold">{qa.score}/100</span>
                              )}
                            </div>
                            <p className="text-zinc-300">"{qa.question}"</p>
                            {qa.candidateAnswer && (
                              <p className="text-[11px] text-zinc-400 italic">Your Answer: "{qa.candidateAnswer}"</p>
                            )}
                            {qa.feedback && (
                              <p className="text-[11px] text-emerald-300/90">AI Feedback: {qa.feedback}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
