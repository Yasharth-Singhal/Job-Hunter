import { Router, Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { AuthService } from '../services/auth.service.js';
import { UserModel } from '../db/models/User.model.js';
import { ProfileModel } from '../db/models/Profile.model.js';
import { ApplicationModel } from '../db/models/Application.model.js';
import { InterviewSessionModel } from '../db/models/InterviewSession.model.js';

export const adminRouter = Router();

function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, error: 'Authorization required' });
  }
  const token = authHeader.split(' ')[1];
  const user = AuthService.verifyToken(token);
  if (!user || user.role !== 'admin') {
    return res.status(403).json({ success: false, error: 'Admin access required' });
  }
  (req as any).adminUser = user;
  next();
}

adminRouter.get('/overview', requireAdmin, async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.json({
        success: true,
        stats: {
          totalUsers: 0,
          totalProfiles: 0,
          totalApplications: 0,
          totalInterviews: 0,
          avgInterviewScore: 0,
          avgTrustScore: 100
        },
        candidates: [],
        topSkills: [],
        topTargetRoles: []
      });
    }

    const [users, profiles, applications, interviews] = await Promise.all([
      UserModel.find({}).sort({ lastLoginAt: -1 }).lean(),
      ProfileModel.find({}).lean(),
      ApplicationModel.find({}).lean(),
      InterviewSessionModel.find({}).lean()
    ]);

    const skillCounts: Record<string, number> = {};
    const roleCounts: Record<string, number> = {};

    profiles.forEach((p: any) => {
      (p.coreSkills || []).forEach((s: string) => {
        skillCounts[s] = (skillCounts[s] || 0) + 1;
      });
      (p.targetRoles || []).forEach((r: string) => {
        roleCounts[r] = (roleCounts[r] || 0) + 1;
      });
    });

    const candidates = users.map((u: any) => {
      const email = u.email.toLowerCase();
      const userProfiles = profiles.filter((p: any) => (p.ownerEmail || '').toLowerCase() === email);
      const primaryProfile = userProfiles.sort((a: any, b: any) => (b.coreSkills?.length || 0) - (a.coreSkills?.length || 0))[0];
      const userApps = applications.filter((a: any) => (a.ownerEmail || '').toLowerCase() === email);
      const userInterviews = interviews.filter((i: any) => (i.ownerEmail || '').toLowerCase() === email);

      const avgInterviewScore = userInterviews.length > 0
        ? Math.round(userInterviews.reduce((acc: number, i: any) => acc + (i.avgScore || 0), 0) / userInterviews.length)
        : null;
      const avgTrustScore = userInterviews.length > 0
        ? Math.round(userInterviews.reduce((acc: number, i: any) => acc + (i.trustScore || 100), 0) / userInterviews.length)
        : null;

      return {
        id: u._id,
        name: u.name,
        email: u.email,
        role: u.role,
        collegeName: primaryProfile?.collegeName || u.collegeName || '—',
        experienceLevel: primaryProfile?.experienceLevel || 'Entry / Fresher',
        location: primaryProfile?.location || 'India',
        targetRoles: primaryProfile?.targetRoles || [],
        skillsCount: primaryProfile?.coreSkills?.length || 0,
        profilesCount: userProfiles.length,
        applicationsCount: userApps.length,
        interviewsCount: userInterviews.length,
        avgInterviewScore,
        avgTrustScore,
        lastLoginAt: u.lastLoginAt
      };
    });

    const avgInterviewScore = interviews.length > 0
      ? Math.round(interviews.reduce((acc: number, i: any) => acc + (i.avgScore || 0), 0) / interviews.length)
      : 0;
    const avgTrustScore = interviews.length > 0
      ? Math.round(interviews.reduce((acc: number, i: any) => acc + (i.trustScore || 100), 0) / interviews.length)
      : 100;

    const topSkills = Object.entries(skillCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([name, count]) => ({ name, count }));

    const topTargetRoles = Object.entries(roleCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name, count]) => ({ name, count }));

    res.json({
      success: true,
      stats: {
        totalUsers: users.length,
        totalProfiles: profiles.length,
        totalApplications: applications.length,
        totalInterviews: interviews.length,
        avgInterviewScore,
        avgTrustScore
      },
      candidates,
      topSkills,
      topTargetRoles
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});
