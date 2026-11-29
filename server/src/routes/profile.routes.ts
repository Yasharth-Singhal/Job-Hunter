import { Router, Request } from 'express';
import { createRequire } from 'module';
import { StoreService } from '../services/store.service.js';
import { AutomationService } from '../services/automation.service.js';
import { AuthService } from '../services/auth.service.js';
import { ResumeParserService } from '../services/resumeParser.service.js';
import { UserAccount } from '../types.js';

const require = createRequire(import.meta.url);
const pdfParse = require('pdf-parse');

export const profileRouter = Router();

function getReqUser(req: Request): UserAccount | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.split(' ')[1];
  return AuthService.verifyToken(token);
}

profileRouter.get('/', (req, res) => {
  try {
    const user = getReqUser(req);
    const activeProfile = StoreService.getActiveProfileForUser(user);
    const profiles = StoreService.getProfilesForUser(user);
    res.json({
      success: true,
      profile: activeProfile,
      profiles,
      activeProfileId: activeProfile.id,
      isAuthenticated: !!user
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

profileRouter.put('/', (req, res) => {
  try {
    const user = getReqUser(req);
    const updated = StoreService.updateActiveProfileForUser(req.body, user);
    const profiles = StoreService.getProfilesForUser(user);
    res.json({ success: true, profile: updated, profiles });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Select active profile
profileRouter.post('/select', async (req, res) => {
  try {
    const user = getReqUser(req);
    const { profileId } = req.body;
    if (!profileId) {
      return res.status(400).json({ success: false, error: 'profileId is required' });
    }

    const switched = StoreService.setActiveProfileForUser(profileId, user);
    if (!switched) {
      return res.status(404).json({ success: false, error: 'Profile not found for your account' });
    }

    res.json({
      success: true,
      message: `Active profile switched to "${switched.profileName}"`,
      profile: switched,
      profiles: StoreService.getProfilesForUser(user)
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Delete a profile
profileRouter.delete('/:id', (req, res) => {
  try {
    const user = getReqUser(req);
    const { id } = req.params;
    const deleted = StoreService.deleteProfileForUser(id, user);
    if (!deleted) {
      return res.status(400).json({ success: false, error: 'Cannot delete the only profile or unauthorized' });
    }
    res.json({
      success: true,
      profile: StoreService.getActiveProfileForUser(user),
      profiles: StoreService.getProfilesForUser(user)
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Resume Upload: Creates a new named profile or updates existing
profileRouter.post('/upload-resume', async (req, res) => {
  try {
    const { fileName, text, base64, profileName } = req.body;
    let cleanText = (text && typeof text === 'string') ? text : '';

    // If PDF base64 is provided, extract real text using pdf-parse
    if (base64 && typeof base64 === 'string') {
      try {
        const base64Data = base64.replace(/^data:.*?;base64,/, '').trim();
        const pdfBuffer = Buffer.from(base64Data, 'base64');
        const parsed = await pdfParse(pdfBuffer);
        if (parsed.text && parsed.text.trim().length > 0) {
          cleanText = parsed.text;
        }
      } catch (pdfErr: any) {
        console.error('PDF parsing error, falling back to raw text if available:', pdfErr.message);
      }
    }

    if (!cleanText || cleanText.trim().length === 0) {
      return res.status(400).json({ 
        success: false, 
        error: 'Resume text content could not be extracted from this file. Please paste your resume text in the box below.' 
      });
    }

    // 1. Physically persist the resume to disk in data/resumes/
    const savedPath = StoreService.saveResumeFile(fileName || 'resume.txt', cleanText);

    // 2. Parse resume using Gemini 1.5 Flash (with automatic fallback to multi-domain rule parser)
    let parsedData = await ResumeParserService.parseWithGemini(cleanText);
    if (!parsedData) {
      parsedData = ResumeParserService.parseRuleBased(cleanText);
    }

    const user = getReqUser(req);
    const candidateName = (parsedData.name && parsedData.name !== 'Candidate') ? parsedData.name : (user?.name || 'Candidate');
    const finalProfileName = profileName || (fileName ? `${candidateName} - ${fileName.replace(/\.[^.]+$/, '')}` : `${candidateName} - Resume`);

    const newProfile = StoreService.createProfileForUser({
      profileName: finalProfileName,
      fileName: fileName || 'Uploaded_Resume.pdf',
      filePath: savedPath,
      name: candidateName,
      email: parsedData.email || user?.email || '',
      phone: parsedData.phone || user?.phone || '',
      location: parsedData.location,
      targetRoles: parsedData.targetRoles && parsedData.targetRoles.length > 0 ? parsedData.targetRoles : ['Software Engineer'],
      coreSkills: parsedData.coreSkills,
      extracurriculars: [],
      interests: parsedData.targetRoles,
      minHourlyRate: 20,
      githubUrl: '',
      linkedinUrl: '',
      portfolioUrl: '',
      resumeSummary: parsedData.resumeSummary || cleanText.substring(0, 300).replace(/[\r\n]+/g, ' ') + '...',
      resumeText: cleanText.substring(0, 8000),
      experienceLevel: parsedData.experienceLevel,
      preferredWorkplace: 'all',
      preferredLocation: parsedData.location,
      collegeName: parsedData.collegeName || user?.collegeName || ''
    }, user);

    res.json({
      success: true,
      message: `Profile "${newProfile.profileName}" calibrated with ${parsedData.coreSkills.length} verified skills!`,
      profile: newProfile,
      profiles: StoreService.getProfilesForUser(user)
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});
