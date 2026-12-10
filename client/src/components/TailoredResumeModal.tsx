import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { X, Printer, Sparkles, RefreshCw, CheckCircle2, Edit3 } from 'lucide-react';
import { Job, ResumeProfile } from '../types';

interface TailoredResumeModalProps {
  job: Job | null;
  profile: ResumeProfile | null;
  onClose: () => void;
}

interface TailoredResumeData {
  headline: string;
  summary: string;
  educationDegree: string;
  educationInstitution: string;
  skillCategories: Array<{ label: string; items: string[] }>;
  experienceProjects: Array<{
    title: string;
    duration: string;
    techOrDomain: string;
    bullets: string[];
  }>;
  matchedKeywords: string[];
  atsScoreEstimate: number;
}

export const TailoredResumeModal: React.FC<TailoredResumeModalProps> = ({ job, profile, onClose }) => {
  if (!job) return null;

  const [loading, setLoading] = useState(true);
  const [tailored, setTailored] = useState<TailoredResumeData | null>(null);
  const [editMode, setEditMode] = useState(false);

  const candidateName = profile?.name || 'Candidate';
  const email = profile?.email || '';
  const phone = profile?.phone || '';
  const location = profile?.location || 'India';
  const portfolio = profile?.portfolioUrl || '';
  const github = profile?.githubUrl || '';
  const linkedin = profile?.linkedinUrl || '';

  const generateTailoredResume = async () => {
    setLoading(true);
    try {
      const res = await axios.post('/api/resume-versions/tailor', { job, profile });
      if (res.data?.success && res.data?.tailored) {
        setTailored(res.data.tailored);
      }
    } catch (err) {
      console.error('Tailor resume error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    generateTailoredResume();
  }, [job.id, profile?.id]);

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-zinc-950/85 backdrop-blur-md animate-in fade-in duration-150">
      <div className="relative w-full max-w-4xl bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[95vh]">
        
        {/* Header */}
        <div className="p-4 border-b border-zinc-800 bg-zinc-900/90 flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-emerald-400" />
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <span>1-Click AI Tailored ATS Resume</span>
                {tailored && (
                  <span className="text-[10px] px-2 py-0.5 rounded font-mono bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 uppercase">
                    {tailored.atsScoreEstimate}% ATS Match
                  </span>
                )}
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Tailored for <b>{job.title}</b> at <b>{job.company}</b> using {candidateName}'s verified profile
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setEditMode(e => !e)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                editMode
                  ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                  : 'bg-zinc-800 hover:bg-zinc-700 border-zinc-700 text-zinc-200'
              }`}
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>{editMode ? 'Done Editing' : 'Edit Text'}</span>
            </button>
            <button
              onClick={generateTailoredResume}
              disabled={loading}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 font-semibold text-xs transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Regenerate</span>
            </button>
            <button
              onClick={handlePrint}
              disabled={loading}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white hover:bg-zinc-200 text-zinc-950 font-bold text-xs transition-colors shadow-sm disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Download / Print PDF</span>
            </button>
            <button onClick={onClose} className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* ATS Keyword Match Strip */}
        {tailored && tailored.matchedKeywords.length > 0 && (
          <div className="px-4 py-2 bg-zinc-950 border-b border-zinc-800 flex flex-wrap items-center gap-1.5 text-[11px] no-print">
            <span className="text-emerald-400 font-semibold flex items-center gap-1 mr-1">
              <CheckCircle2 className="w-3.5 h-3.5" /> ATS Keywords Injected:
            </span>
            {tailored.matchedKeywords.map((kw, i) => (
              <span key={i} className="px-2 py-0.5 rounded bg-emerald-950/50 text-emerald-300 border border-emerald-800/40 font-mono text-[10px]">
                {kw}
              </span>
            ))}
          </div>
        )}

        {/* Printable Resume Canvas */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-8 bg-zinc-950 flex justify-center">
          {loading || !tailored ? (
            <div className="w-full max-w-[800px] bg-zinc-900/40 border border-zinc-800 rounded-xl p-12 flex flex-col items-center justify-center text-center space-y-3">
              <RefreshCw className="w-8 h-8 text-emerald-400 animate-spin" />
              <div className="text-sm font-semibold text-white">Tailoring ATS Resume with Gemini AI...</div>
              <p className="text-xs text-zinc-400 max-w-md">
                Aligning {candidateName}'s verified skills and experience with {job.company}'s requirements for {job.title}.
              </p>
            </div>
          ) : (
            <div 
              id="printable-resume" 
              className="w-full max-w-[800px] bg-white text-zinc-900 p-8 sm:p-10 shadow-2xl rounded-sm font-sans text-xs leading-relaxed space-y-4"
            >
              {/* Resume Header */}
              <div className="border-b-2 border-zinc-900 pb-3 text-center space-y-1">
                <h1 className="text-2xl font-bold uppercase tracking-wider text-zinc-900">{candidateName}</h1>
                <div className="text-[11px] font-semibold text-zinc-700">{tailored.headline}</div>
                <div className="text-[11px] text-zinc-700 font-medium flex flex-wrap justify-center items-center gap-2">
                  {email && <span>{email}</span>}
                  {email && phone && <span>•</span>}
                  {phone && <span>{phone}</span>}
                  {(email || phone) && location && <span>•</span>}
                  {location && <span>{location}</span>}
                </div>
                {(portfolio || github || linkedin) && (
                  <div className="text-[10px] text-zinc-600 font-mono flex flex-wrap justify-center items-center gap-2 pt-0.5">
                    {portfolio && <span>Portfolio: {portfolio}</span>}
                    {github && <span>• GitHub: {github}</span>}
                    {linkedin && <span>• LinkedIn: {linkedin}</span>}
                  </div>
                )}
              </div>

              {/* Target Alignment Summary */}
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider border-b border-zinc-300 pb-1 text-zinc-900">
                  Professional Summary
                </h2>
                {editMode ? (
                  <textarea
                    value={tailored.summary}
                    onChange={(e) => setTailored({ ...tailored, summary: e.target.value })}
                    rows={3}
                    className="w-full mt-1 p-2 border border-zinc-300 rounded text-[11px] text-zinc-800"
                  />
                ) : (
                  <p className="mt-1 text-zinc-700 text-[11px] leading-relaxed">{tailored.summary}</p>
                )}
              </div>

              {/* Education */}
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider border-b border-zinc-300 pb-1 text-zinc-900">
                  Education
                </h2>
                <div className="flex items-center justify-between text-[11px] mt-1 font-semibold text-zinc-900">
                  <span>{tailored.educationDegree}</span>
                </div>
                <div className="text-[11px] text-zinc-700 font-medium">{tailored.educationInstitution}</div>
              </div>

              {/* Skills (100% Candidate-Authentic) */}
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider border-b border-zinc-300 pb-1 text-zinc-900">
                  Core Competencies & Skills (ATS Tailored)
                </h2>
                <div className="mt-1 space-y-1 text-[11px] text-zinc-800">
                  {tailored.skillCategories.map((cat, idx) => (
                    <div key={idx}>
                      <strong>{cat.label}:</strong> {cat.items.join(', ')}
                    </div>
                  ))}
                </div>
              </div>

              {/* Tailored Experience & Projects */}
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider border-b border-zinc-300 pb-1 text-zinc-900">
                  Relevant Experience & Key Projects
                </h2>
                
                <div className="mt-2 space-y-3">
                  {tailored.experienceProjects.map((proj, pIdx) => (
                    <div key={pIdx}>
                      <div className="flex items-center justify-between text-[11px] font-bold text-zinc-900">
                        <span>{proj.title}</span>
                        <span>{proj.duration}</span>
                      </div>
                      <div className="text-[10px] text-zinc-600 italic">{proj.techOrDomain}</div>
                      <ul className="list-disc pl-4 mt-1 text-[11px] text-zinc-700 space-y-1">
                        {proj.bullets.map((b, bIdx) => (
                          <li key={bIdx}>
                            {editMode ? (
                              <input
                                type="text"
                                value={b}
                                onChange={(e) => {
                                  const next = [...tailored.experienceProjects];
                                  next[pIdx].bullets[bIdx] = e.target.value;
                                  setTailored({ ...tailored, experienceProjects: next });
                                }}
                                className="w-full px-1.5 py-0.5 border border-zinc-300 rounded text-[11px]"
                              />
                            ) : (
                              b
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
