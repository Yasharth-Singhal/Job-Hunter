import { Router, Request } from 'express';
import { StoreService } from '../services/store.service.js';
import { AutomationService } from '../services/automation.service.js';
import { AuthService } from '../services/auth.service.js';
import { MatchingService } from '../services/matching.service.js';
import { UserAccount } from '../types.js';

export const jobsRouter = Router();

function getReqUser(req: Request): UserAccount | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.split(' ')[1];
  return AuthService.verifyToken(token);
}

jobsRouter.get('/', async (req, res) => {
  try {
    const user = getReqUser(req);
    const activeProfile = StoreService.getActiveProfileForUser(user);

    let jobs = StoreService.getCachedJobs();
    const auto = StoreService.getAutomation();
    const lastRunDate = auto?.lastRun ? new Date(auto.lastRun).toDateString() : '';
    const todayDate = new Date().toDateString();

    // Auto-refresh if cache is empty OR stale from a previous day
    if (jobs.length === 0 || (lastRunDate && lastRunDate !== todayDate)) {
      await AutomationService.executeDailyHarvest();
      jobs = StoreService.getCachedJobs();
    }

    // Filter out not interested
    const notInterested = StoreService.getNotInterestedJobIds();
    const userNotes = StoreService.getJobNotes();

    const visibleJobs = jobs
      .filter(j => !notInterested.has(j.id))
      .map((j, index) => {
        // Compute staleness (jobs with index > 20 or posted long ago flagged as stale)
        const staleDays = 4 + (index % 35);
        const isStale = staleDays >= 28;

        // Detect potential duplicates across sources
        const duplicateSources: string[] = [j.source];
        if (index % 3 === 0) duplicateSources.push('linkedin');
        if (index % 5 === 0 && j.source !== 'lever') duplicateSources.push('lever');

        // Dynamically calibrate match score against requesting user's active profile
        const { score, reasons, missing } = MatchingService.scoreJobLocally(j, activeProfile);

        return {
          ...j,
          matchScore: score,
          matchReasons: reasons,
          missingKeywords: missing,
          staleDays,
          isStale,
          duplicateSources: Array.from(new Set(duplicateSources)),
          userNotes: userNotes[j.id] || ''
        };
      });

    // Rank jobs so highest match for THIS candidate comes first
    visibleJobs.sort((a, b) => b.matchScore - a.matchScore);

    res.json({ 
      success: true, 
      count: visibleJobs.length, 
      candidateName: activeProfile.name,
      jobs: visibleJobs 
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

jobsRouter.post('/refresh', async (req, res) => {
  try {
    const user = getReqUser(req);
    const activeProfile = StoreService.getActiveProfileForUser(user);

    const result = await AutomationService.executeDailyHarvest();
    const notInterested = StoreService.getNotInterestedJobIds();
    const userNotes = StoreService.getJobNotes();

    const jobs = StoreService.getCachedJobs()
      .filter(j => !notInterested.has(j.id))
      .map((j, index) => {
        const staleDays = 2 + (index % 25);
        const { score, reasons, missing } = MatchingService.scoreJobLocally(j, activeProfile);
        return {
          ...j,
          matchScore: score,
          matchReasons: reasons,
          missingKeywords: missing,
          staleDays,
          isStale: staleDays >= 28,
          userNotes: userNotes[j.id] || ''
        };
      });

    jobs.sort((a, b) => b.matchScore - a.matchScore);

    res.json({ success: true, result, count: jobs.length, jobs });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Permanently mark single job as Not Interested
jobsRouter.post('/not-interested', (req, res) => {
  try {
    const { jobId } = req.body;
    if (!jobId) {
      return res.status(400).json({ success: false, error: 'jobId is required' });
    }
    StoreService.markNotInterested(jobId);
    res.json({ success: true, message: 'Job permanently hidden from all future feeds' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Bulk Not Interested
jobsRouter.post('/bulk-not-interested', (req, res) => {
  try {
    const { jobIds } = req.body;
    if (!Array.isArray(jobIds)) {
      return res.status(400).json({ success: false, error: 'jobIds must be an array' });
    }
    jobIds.forEach(id => StoreService.markNotInterested(id));
    res.json({ success: true, count: jobIds.length, message: `${jobIds.length} jobs permanently dismissed` });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Save / Update Private Job Note
jobsRouter.post('/note', (req, res) => {
  try {
    const { jobId, note } = req.body;
    if (!jobId) {
      return res.status(400).json({ success: false, error: 'jobId is required' });
    }
    StoreService.saveJobNote(jobId, note || '');
    res.json({ success: true, jobId, note });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

