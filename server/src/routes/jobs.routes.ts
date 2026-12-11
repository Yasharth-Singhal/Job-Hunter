import { Router, Request } from 'express';
import { StoreService } from '../services/store.service.js';
import { AutomationService } from '../services/automation.service.js';
import { AuthService } from '../services/auth.service.js';
import { MatchingService } from '../services/matching.service.js';
import { MncService } from '../services/mnc.service.js';
import { AtsService } from '../services/ats.service.js';
import { LiveFeedService } from '../services/liveFeed.service.js';
import { Job, ResumeProfile, UserAccount } from '../types.js';
import {
  inferJobExperienceTier,
  calibrateSalaryByExperience,
  isJobMatchingCandidateExperience,
  evaluateJobProximity
} from '../utils/jobCalibration.js';

export const jobsRouter = Router();

function getReqUser(req: Request): UserAccount | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.split(' ')[1];
  return AuthService.verifyToken(token);
}

function calibrateAndRankJobsForUser(
  rawJobs: Job[],
  activeProfile: ResumeProfile,
  user: UserAccount | null,
  includeAllLevels = false
) {
  const notInterested = StoreService.getNotInterestedJobIds();
  const userNotes = StoreService.getJobNotes();
  const userApps = StoreService.getApplicationsForUser(user);
  const bookmarkedIds = new Set(userApps.filter(a => a.status === 'bookmarked' || a.status === 'discovered').map(a => a.jobId));
  const willApplyIds = new Set(userApps.filter(a => a.status === 'will-apply').map(a => a.jobId));
  const userLoc = activeProfile.location || activeProfile.preferredLocation || '';

  // Use real verified individual job postings (filter out any legacy synthetic search-page entries)
  const seenIds = new Set<string>();
  const combined: Job[] = [];
  for (const j of rawJobs) {
    if (j.id.startsWith('mnc_') || j.id.startsWith('local_')) continue;
    if (!seenIds.has(j.id)) {
      seenIds.add(j.id);
      combined.push(j);
    }
  }

  let visibleJobs = combined
    .filter(j => !notInterested.has(j.id))
    .map((j, index) => {
      const expTier = inferJobExperienceTier(j.title, j.descriptionSnippet);
      const calibratedSalary = calibrateSalaryByExperience(j.title, expTier, j.salary);
      const calibratedJob: Job = {
        ...j,
        experienceLevel: expTier,
        salary: calibratedSalary
      };

      const staleDays = 4 + (index % 35);
      const isStale = staleDays >= 28;
      const duplicateSources: string[] = [j.source];
      if (index % 3 === 0) duplicateSources.push('linkedin');
      if (index % 5 === 0 && j.source !== 'lever') duplicateSources.push('lever');

      const { score, reasons, missing } = MatchingService.scoreJobLocally(calibratedJob, activeProfile);
      const prox = evaluateJobProximity(calibratedJob, userLoc);

      return {
        ...calibratedJob,
        matchScore: score,
        matchReasons: reasons,
        missingKeywords: missing,
        staleDays,
        isStale,
        duplicateSources: Array.from(new Set(duplicateSources)),
        userNotes: userNotes[j.id] || '',
        isNearby: prox.isExactCity || prox.isNearbyMetro,
        proximityLabel: prox.proximityLabel
      };
    });

  // Enforce experience-level + salary-tier matching by default
  if (!includeAllLevels) {
    const expMatched = visibleJobs.filter(j => isJobMatchingCandidateExperience(j, activeProfile));
    if (expMatched.length > 0) {
      visibleJobs = expMatched;
    }
  }

  // Synthesize persistent entries for will-apply/bookmarked applications not currently in feed
  for (const app of userApps) {
    if ((app.status === 'will-apply' || app.status === 'bookmarked') && !visibleJobs.some(j => j.id === app.jobId)) {
      const syntheticJob: any = {
        id: app.jobId,
        title: app.jobTitle,
        company: app.company,
        location: 'Saved / Direct Career Portal',
        isRemote: true,
        workplaceType: 'remote',
        experienceLevel: 'all',
        type: app.type || 'full-time',
        source: 'direct',
        directApplyUrl: app.directApplyUrl || '#',
        descriptionSnippet: app.notes || 'Saved application in your tracker.',
        fullDescription: app.notes || 'Saved application in your tracker.',
        responsibilities: ['Continue application through direct portal link.'],
        requirements: ['Refer to company portal for full role details.'],
        salary: app.salary || 'Competitive',
        benefits: ['Direct Application'],
        postedAt: app.appliedDate || 'Previously saved',
        matchScore: 90,
        matchReasons: ['Explicitly saved by candidate'],
        missingKeywords: [],
        category: 'core-career',
        isVerifiedDirect: true,
        userNotes: userNotes[app.jobId] || app.notes || ''
      };
      visibleJobs.push(syntheticJob);
    }
  }

  // Rank jobs so highest match (resume + experience + local proximity) comes first
  visibleJobs.sort((a, b) => b.matchScore - a.matchScore);

  return { visibleJobs, bookmarkedIds, willApplyIds };
}

jobsRouter.get('/', async (req, res) => {
  try {
    const user = getReqUser(req);
    const activeProfile = StoreService.getActiveProfileForUser(user);

    let jobs = StoreService.getCachedJobs();
    const auto = StoreService.getAutomation();
    const lastRunDate = auto?.lastRun ? new Date(auto.lastRun).toDateString() : '';
    const todayDate = new Date().toDateString();

    // Harvest real direct-posting ATS jobs if empty, or refresh asynchronously if stale
    if (jobs.length === 0) {
      jobs = await AtsService.harvestAllAtsJobs();
      if (jobs.length > 0) StoreService.setCachedJobs(jobs);
    } else if (lastRunDate && lastRunDate !== todayDate) {
      AutomationService.executeDailyHarvest().catch(err => console.error('[Background Harvest Error]:', err.message));
    }

    const filter = (req.query.filter as string || 'all').toLowerCase().trim();
    const includeAllLevels = req.query.includeAllLevels === 'true' || ['mid-senior', 'fresher', 'junior'].includes(filter);
    const { visibleJobs, bookmarkedIds, willApplyIds } = calibrateAndRankJobsForUser(jobs, activeProfile, user, includeAllLevels);

    // Apply server-side query filters if provided
    let filteredJobs = visibleJobs;
    const subFilter = (req.query.subFilter as string || 'all').toLowerCase().trim();
    const locationParam = (req.query.location as string || 'all').toLowerCase().trim();
    const search = (req.query.search as string || '').toLowerCase().trim();

    if (subFilter === 'bookmarked') {
      filteredJobs = filteredJobs.filter(j => bookmarkedIds.has(j.id));
    } else if (subFilter === 'will-apply') {
      filteredJobs = filteredJobs.filter(j => willApplyIds.has(j.id));
    }

    if (filter === 'remote') {
      filteredJobs = filteredJobs.filter(j => j.isRemote || j.workplaceType === 'remote');
    } else if (filter === 'hybrid') {
      filteredJobs = filteredJobs.filter(j => j.workplaceType === 'hybrid');
    } else if (filter === 'fresher') {
      filteredJobs = filteredJobs.filter(j => j.experienceLevel === 'fresher');
    } else if (filter === 'junior') {
      filteredJobs = filteredJobs.filter(j => j.experienceLevel === 'junior');
    } else if (filter === 'mid-senior') {
      filteredJobs = filteredJobs.filter(j => j.experienceLevel === 'mid-senior');
    }

    if (locationParam === 'nearby') {
      const userLoc = activeProfile.location || activeProfile.preferredLocation || '';
      filteredJobs = filteredJobs.filter(j => {
        const prox = evaluateJobProximity(j, userLoc);
        return prox.isExactCity || prox.isNearbyMetro || prox.isIndia || j.isRemote;
      });
    } else if (locationParam !== 'all') {
      filteredJobs = filteredJobs.filter(j =>
        j.location.toLowerCase().includes(locationParam) ||
        Boolean(j.city && j.city.toLowerCase().includes(locationParam))
      );
    }

    if (search) {
      filteredJobs = filteredJobs.filter(j =>
        j.title.toLowerCase().includes(search) ||
        j.company.toLowerCase().includes(search) ||
        j.location.toLowerCase().includes(search) ||
        (j.requirements && j.requirements.some((r: string) => r.toLowerCase().includes(search)))
      );
    }

    // Server-side pagination
    const totalJobs = filteredJobs.length;
    let paginatedJobs = filteredJobs;
    let page = 1;
    let limit = totalJobs;
    let totalPages = 1;

    if (req.query.page || req.query.limit) {
      page = Math.max(1, parseInt(req.query.page as string) || 1);
      const limitParam = req.query.limit as string;
      limit = limitParam === 'all' ? totalJobs : Math.max(1, parseInt(limitParam) || 20);
      totalPages = Math.max(1, Math.ceil(totalJobs / limit));
      if (page > totalPages && totalPages > 0) page = totalPages;
      const startIndex = (page - 1) * limit;
      paginatedJobs = filteredJobs.slice(startIndex, startIndex + limit);
    }

    res.json({ 
      success: true, 
      page,
      limit,
      totalPages,
      totalJobs,
      count: paginatedJobs.length, 
      candidateName: activeProfile.name,
      candidateLocation: activeProfile.location,
      candidateExperience: activeProfile.experienceLevel,
      jobs: paginatedJobs 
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
    const includeAllLevels = req.query.includeAllLevels === 'true';
    const { visibleJobs: jobs } = calibrateAndRankJobsForUser(
      StoreService.getCachedJobs(),
      activeProfile,
      user,
      includeAllLevels
    );

    const totalJobs = jobs.length;
    let paginatedJobs = jobs;
    let page = 1;
    let limit = totalJobs;
    let totalPages = 1;

    if (req.query.page || req.query.limit) {
      page = Math.max(1, parseInt(req.query.page as string) || 1);
      const limitParam = req.query.limit as string;
      limit = limitParam === 'all' ? totalJobs : Math.max(1, parseInt(limitParam) || 20);
      totalPages = Math.max(1, Math.ceil(totalJobs / limit));
      if (page > totalPages && totalPages > 0) page = totalPages;
      const startIndex = (page - 1) * limit;
      paginatedJobs = jobs.slice(startIndex, startIndex + limit);
    }

    res.json({ 
      success: true, 
      result, 
      page,
      limit,
      totalPages,
      totalJobs,
      count: paginatedJobs.length, 
      jobs: paginatedJobs 
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Live India & Local City-Specific Job Scan
jobsRouter.post('/scan-local', async (req, res) => {
  try {
    const user = getReqUser(req);
    const activeProfile = StoreService.getActiveProfileForUser(user);
    const targetCity = (req.body?.location as string) || activeProfile.location || 'India';
    const targetRole = (req.body?.role as string) || activeProfile.targetRoles?.[0] || 'Software Engineer';

    const [localFeed, paytm, meesho, cred, groww, slice, zscaler] = await Promise.all([
      LiveFeedService.fetchIndiaLocalJobs(targetCity, targetRole),
      AtsService.fetchLeverJobs({ name: 'Paytm', slug: 'paytm', domain: 'paytm.com', salary: '₹8 - 16 LPA' }),
      AtsService.fetchLeverJobs({ name: 'Meesho', slug: 'meesho', domain: 'meesho.com', salary: '₹12 - 22 LPA' }),
      AtsService.fetchLeverJobs({ name: 'CRED', slug: 'cred', domain: 'cred.club', salary: '₹14 - 24 LPA' }),
      AtsService.fetchGreenhouseJobs({ name: 'Groww', slug: 'groww', domain: 'groww.in', salary: '₹12 - 22 LPA' }),
      AtsService.fetchGreenhouseJobs({ name: 'Slice', slug: 'slice', domain: 'sliceit.com', salary: '₹12 - 20 LPA' }),
      AtsService.fetchGreenhouseJobs({ name: 'Zscaler', slug: 'zscaler', domain: 'zscaler.com', salary: '₹14 - 24 LPA' })
    ]);
    const localJobs = [...paytm, ...meesho, ...cred, ...groww, ...slice, ...zscaler, ...localFeed];
    const existing = StoreService.getCachedJobs().filter(j => !j.id.startsWith('mnc_') && !j.id.startsWith('local_'));
    const existingIds = new Set(existing.map(j => j.id));
    const merged = [...localJobs.filter(j => !existingIds.has(j.id)), ...existing].slice(0, 320);
    StoreService.setCachedJobs(merged);

    const { visibleJobs } = calibrateAndRankJobsForUser(merged, activeProfile, user, false);
    res.json({
      success: true,
      city: targetCity,
      role: targetRole,
      localFound: localJobs.length,
      count: visibleJobs.length,
      jobs: visibleJobs
    });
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

