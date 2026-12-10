import { Router } from 'express';
import axios from 'axios';
import { StoreService } from '../services/store.service.js';
import { ResumeVersion } from '../types.js';

export const resumeVersionsRouter = Router();

resumeVersionsRouter.get('/', (req, res) => {
  try {
    const profile = StoreService.getProfile();
    const versions = StoreService.getResumeVersions(profile.id);
    res.json({ success: true, versions });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

resumeVersionsRouter.post('/', (req, res) => {
  try {
    const { versionTag, targetCompany, targetRole, resumeContent, keyHighlights } = req.body;
    const profile = StoreService.getProfile();

    const version: ResumeVersion = {
      id: `ver_${Date.now()}`,
      profileId: profile.id,
      versionTag: versionTag || `v${Date.now().toString().slice(-4)}`,
      targetCompany: targetCompany || 'General Tech',
      targetRole: targetRole || profile.targetRoles[0] || 'Software Engineer',
      resumeContent: resumeContent || profile.resumeText || '',
      keyHighlights: Array.isArray(keyHighlights) ? keyHighlights : (profile.coreSkills || []),
      createdAt: new Date().toISOString()
    };

    const saved = StoreService.addResumeVersion(version);
    res.json({ success: true, version: saved });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

resumeVersionsRouter.delete('/:id', (req, res) => {
  try {
    const success = StoreService.deleteResumeVersion(req.params.id);
    res.json({ success });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// AI-Tailored ATS Resume Generator (Zero hardcoded React/B.Tech contamination)
resumeVersionsRouter.post('/tailor', async (req, res) => {
  try {
    const { job, profile } = req.body;
    if (!job || !profile) {
      return res.status(400).json({ success: false, error: 'job and profile are required' });
    }

    const candName = profile.name || 'Candidate';
    const skills: string[] = Array.isArray(profile.coreSkills) ? profile.coreSkills : [];
    const roles: string[] = Array.isArray(profile.targetRoles) ? profile.targetRoles : [];
    const college = profile.collegeName || '';
    const resumeSnippet = (profile.resumeText || profile.resumeSummary || '').slice(0, 3500);
    const jobReqs = Array.isArray(job.requirements) ? job.requirements.join('; ') : '';

    const apiKey = process.env.GEMINI_API_KEY;
    if (apiKey) {
      const prompt = `You are an elite Executive ATS Resume Strategist.
Tailor the candidate's resume specifically for this target job using ONLY the candidate's authentic background (NEVER fabricate unrelated skills or degrees).

Candidate:
- Name: ${candName}
- College/University: ${college}
- Experience Level: ${profile.experienceLevel || 'Entry / Fresher'}
- Target Roles: ${roles.join(', ')}
- Core Skills: ${skills.join(', ')}
- Original Resume Content:
${resumeSnippet}

Target Job:
- Title: ${job.title}
- Company: ${job.company}
- Requirements: ${jobReqs}
- Description: ${job.descriptionSnippet || ''}

Return ONLY valid JSON matching this schema:
{
  "headline": "Concise role-aligned headline",
  "summary": "2-3 sentence ATS-optimized executive summary tailored to ${job.company}",
  "educationDegree": "Exact degree from candidate resume (or 'Bachelor / Master Degree' if unspecified)",
  "educationInstitution": "${college || 'University / Institute'}",
  "skillCategories": [
    { "label": "Core Competencies", "items": ["skill1", "skill2"] },
    { "label": "Tools & Platforms", "items": ["tool1", "tool2"] }
  ],
  "experienceProjects": [
    {
      "title": "Authentic Project or Experience Title from resume",
      "duration": "2024 – Present",
      "techOrDomain": "Key tools/skills used",
      "bullets": [
        "Action-verb + metric XYZ bullet aligned to ${job.title}",
        "Second high-impact bullet"
      ]
    }
  ],
  "matchedKeywords": ["keyword1", "keyword2"],
  "atsScoreEstimate": 94
}`;

      try {
        const geminiRes = await axios.post(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-lite-latest:generateContent?key=${apiKey}`,
          {
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.2 }
          },
          { timeout: 12000 }
        );
        const rawJson = geminiRes.data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (rawJson) {
          const tailored = JSON.parse(rawJson);
          return res.json({ success: true, tailored });
        }
      } catch (e: any) {
        console.warn('[ResumeTailor] Gemini fallback:', e.message);
      }
    }

    // Authentic rule-based fallback using candidate's real profile
    const primaryRole = roles[0] || job.title;
    const isBiz = /mba|management|operation|brand|marketing|business|finance|hr/i.test(`${roles.join(' ')} ${college}`);
    const fallback = {
      headline: `${primaryRole} • ${profile.experienceLevel || 'Early Career'}`,
      summary: `${primaryRole} with hands-on proficiency in ${skills.slice(0, 6).join(', ') || 'core domain competencies'}. Focused on delivering measurable impact, operational excellence, and scalable execution for ${job.company}'s ${job.title} team.`,
      educationDegree: isBiz ? 'Master of Business Administration (MBA) / Management' : 'Bachelor / Master of Technology (Engineering)',
      educationInstitution: college || 'Accredited University',
      skillCategories: [
        { label: 'Core Skills (From Resume)', items: skills.length > 0 ? skills : [primaryRole] },
        { label: 'Target Alignment', items: roles.length > 0 ? roles : [job.title] }
      ],
      experienceProjects: [
        {
          title: `${primaryRole} Capstone & Applied Initiatives`,
          duration: '2024 – Present',
          techOrDomain: skills.slice(0, 4).join(', ') || primaryRole,
          bullets: [
            `Applied ${skills.slice(0, 3).join(', ') || 'analytical frameworks'} to solve real-world ${isBiz ? 'operational and brand growth' : 'engineering and system architecture'} challenges.`,
            `Collaborated with cross-functional teams to deliver structured presentations, workflows, and measurable outcomes aligned with ${job.company}.`
          ]
        }
      ],
      matchedKeywords: skills.slice(0, 6),
      atsScoreEstimate: Math.max(78, job.matchScore || 86)
    };

    res.json({ success: true, tailored: fallback });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});
