import axios from 'axios';
import { Job, ResumeProfile } from '../types.js';
import { HrAuditService } from './hrAudit.service.js';
import { evaluateJobProximity } from '../utils/jobCalibration.js';

export class MatchingService {
  public static scoreJobLocally(job: Job, profile: ResumeProfile): { score: number; reasons: string[]; missing: string[] } {
    let score = 25;
    const reasons: string[] = [];
    const missing: string[] = [];

    const jobTitle = job.title.toLowerCase();
    const jobText = (job.title + ' ' + (job.descriptionSnippet || '') + ' ' + (job.department || '')).toLowerCase();

    // 1. Identify Candidate and Job Domain
    const isBusinessCandidate = (profile.targetRoles || []).some(r => /mba|management|operation|business|marketing|sales|brand|finance|hr|consulting|strategy/i.test(r)) || /business|mba/i.test(profile.collegeName || '');
    const isTechCandidate = (profile.targetRoles || []).some(r => /software|developer|engineer|frontend|backend|full stack|devops|data scientist|ai|ml|vlsi|coder/i.test(r));

    const isSoftwareJob = /software engineer|software developer|frontend|backend|full stack|devops|sde|web developer|systems engineer|cloud engineer|embedded engineer|firmware|hardware/i.test(jobTitle);
    const isBusinessJob = /operation|business|marketing|sales|brand|strategy|finance|hr|human resources|management|trainee|analyst|supply chain|consulting|coordinator|executive/i.test(jobTitle);

    // Domain matching & penalty
    if (isBusinessCandidate && !isTechCandidate) {
      if (isSoftwareJob) {
        score -= 40;
        reasons.push('Domain mismatch: Technical engineering role');
      } else if (isBusinessJob) {
        score += 25;
        reasons.push('Domain match: Business & Operations track');
      }
    } else if (isTechCandidate && !isBusinessCandidate) {
      if (isBusinessJob && !/product manager|technical program/i.test(jobTitle)) {
        score -= 25;
        reasons.push('Domain mismatch: Non-technical role');
      } else if (isSoftwareJob) {
        score += 25;
        reasons.push('Domain match: Core Software & Engineering track');
      }
    }

    // 2. Experience Level & Seniority Calibration
    const expStr = (profile.experienceLevel || '').toLowerCase();
    const isFresherCandidate = expStr.includes('entry') || expStr.includes('fresher') || expStr.includes('0-1') || (profile.targetRoles || []).some(r => /intern|trainee|fresher|graduate/i.test(r));
    const isJuniorCandidate = expStr.includes('junior') || expStr.includes('1-2');
    const isSeniorCandidate = expStr.includes('senior') || expStr.includes('5+');

    const isSeniorJob = /manager|director|vp|head of|lead|principal|staff|architect|senior|sr\.|5\+|6\+|8\+/i.test(jobTitle);
    const isFresherJob = /intern|internship|trainee|fresher|graduate|early career|entry level|associate|junior|jr\.|0-1/i.test(jobTitle);

    if (isFresherCandidate) {
      if (isFresherJob && !isSeniorJob) {
        score += 26;
        reasons.push('Ideal fit for Fresher / Intern / Trainee level');
      } else if (isSeniorJob) {
        score -= 35;
        reasons.push('Seniority mismatch: Requires 5+ years / Managerial experience');
      }
    } else if (isJuniorCandidate) {
      if (isFresherJob || /junior|associate|sde 1|analyst/i.test(jobTitle)) {
        score += 15;
        reasons.push('Good match for Junior / Associate level');
      } else if (isSeniorJob) {
        score -= 15;
        reasons.push('Requires higher seniority than your 1-2 yrs profile');
      }
    } else if (isSeniorCandidate) {
      if (isSeniorJob) {
        score += 25;
        reasons.push('Aligned with your Senior / Leadership background');
      } else if (isFresherJob) {
        score -= 20;
        reasons.push('Entry-level opening below your seniority');
      }
    }

    // 3. Target Role Alignment
    let roleMatched = false;
    for (const role of (profile.targetRoles || [])) {
      const rLower = role.toLowerCase().trim();
      const cleanWord = rLower.replace(/\b(intern|trainee|associate|manager|lead|engineer|developer)\b/gi, '').trim();

      if (rLower.length > 2 && jobTitle.includes(rLower)) {
        score += 30;
        roleMatched = true;
        reasons.push(`Direct match for your target role: ${role}`);
        break;
      } else if (cleanWord.length > 2 && jobTitle.includes(cleanWord)) {
        score += 20;
        roleMatched = true;
        reasons.push(`High alignment with ${cleanWord}`);
        break;
      }
    }

    if (!roleMatched && (profile.targetRoles || []).length > 0) {
      const anyPart = (profile.targetRoles || []).some(r => {
        const parts = r.toLowerCase().split(/[\s/()]+/).filter(p => p.length > 3);
        return parts.some(p => jobText.includes(p));
      });
      if (anyPart) {
        score += 10;
        reasons.push('Keyword overlap with target track');
      }
    }

    // 4. Core Skills Matching
    let matchedSkillsCount = 0;
    for (const skill of (profile.coreSkills || [])) {
      if (skill.length > 1 && jobText.includes(skill.toLowerCase())) {
        matchedSkillsCount++;
      }
    }

    if (matchedSkillsCount > 0) {
      const skillBonus = Math.min(20, matchedSkillsCount * 5);
      score += skillBonus;
      reasons.push(`Direct skill overlap (${matchedSkillsCount} skills found)`);
    }

    // 5. Location Proximity & Remote Preferences (Based on User's Current Location)
    const userLoc = profile.location || profile.preferredLocation || '';
    const prox = evaluateJobProximity(job, userLoc);

    if (prox.isExactCity) {
      score += 20;
      reasons.push(`Local match: Directly in your area (${userLoc})`);
    } else if (prox.isNearbyMetro) {
      score += 16;
      reasons.push(`Nearby metro hub to ${userLoc}`);
    } else if (prox.isIndia) {
      score += 10;
      reasons.push('India regional opening');
    } else if (job.isRemote) {
      score += 6;
      reasons.push('100% Remote friendly');
    } else if (prox.isForeignOnsite) {
      score -= 25;
      reasons.push('Outside your region (Foreign onsite)');
    }

    // 6. Verified Source credibility
    if (job.source === 'greenhouse' || job.source === 'lever' || job.source === 'ashby' || job.source === 'mnc') {
      score += 4;
      reasons.push('Direct official verified listing');
    }

    const finalScore = Math.min(98, Math.max(20, score));

    return {
      score: finalScore,
      reasons: reasons.slice(0, 3),
      missing: missing.slice(0, 2)
    };
  }

  public static async scoreWithGemini(job: Job, profile: ResumeProfile, apiKey: string): Promise<{ score: number; reasons: string[] }> {
    try {
      const prompt = `You are an executive talent recruiter. Evaluate the fit between this candidate profile and this job opening.
Candidate:
- Roles: ${profile.targetRoles.join(', ')}
- Skills: ${profile.coreSkills.join(', ')}
- Experience: ${profile.experienceLevel}

Job:
- Title: ${job.title}
- Company: ${job.company}
- Snippet: ${job.descriptionSnippet}

Return ONLY a valid JSON object in this format:
{"score": 85, "reasons": ["Reason 1", "Reason 2"]}
Do not include backticks, markdown, or commentary.`;

      const res = await axios.post(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent?key=${apiKey}`,
        {
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' }
        },
        { timeout: 5000 }
      );

      const text = res.data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) {
        const parsed = JSON.parse(text);
        return {
          score: Math.min(99, Math.max(50, parsed.score || 80)),
          reasons: Array.isArray(parsed.reasons) ? parsed.reasons : ['Skills match candidate criteria']
        };
      }
    } catch (err) {}

    const fallback = this.scoreJobLocally(job, profile);
    return { score: fallback.score, reasons: fallback.reasons };
  }

  public static async scoreAndRankJobs(jobs: Job[], profile: ResumeProfile): Promise<Job[]> {
    const apiKey = process.env.GEMINI_API_KEY;

    // Fast first pass: Score all jobs locally (instant, zero memory overhead)
    const preScored = jobs.map(job => {
      const local = this.scoreJobLocally(job, profile);
      const hrAudit = HrAuditService.generateHrAudit(job, profile);
      return {
        ...job,
        matchScore: local.score,
        matchReasons: local.reasons,
        missingKeywords: hrAudit.criticalKeywordsToAdd,
        hrAudit
      };
    });

    // Sort descending so the most relevant openings come first
    preScored.sort((a, b) => b.matchScore - a.matchScore);

    // Calibrate top 8 highest-potential jobs with Gemini AI (throttled to avoid RAM spikes on 512MB container)
    const topCount = Math.min(8, preScored.length);
    const topCandidates = preScored.slice(0, topCount);
    const remaining = preScored.slice(topCount);

    const enrichedTop = await Promise.all(
      topCandidates.map(async (job) => {
        let finalScore = job.matchScore;
        let finalReasons = job.matchReasons;

        if (apiKey && apiKey.trim() !== '') {
          try {
            const geminiRes = await this.scoreWithGemini(job, profile, apiKey);
            finalScore = geminiRes.score;
            finalReasons = geminiRes.reasons;
          } catch {
            // Keep rule-based match on error/timeout
          }
        }

        const interviewPrep = HrAuditService.generateInterviewHelper(job, profile);

        return {
          ...job,
          matchScore: finalScore,
          matchReasons: finalReasons,
          interviewPrep
        };
      })
    );

    const allScored = [...enrichedTop, ...remaining];
    allScored.sort((a, b) => b.matchScore - a.matchScore);
    return allScored;
  }
}
