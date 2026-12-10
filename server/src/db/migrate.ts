import { UserModel } from './models/User.model.js';
import { ProfileModel } from './models/Profile.model.js';
import { ApplicationModel } from './models/Application.model.js';
import { StoreService } from '../services/store.service.js';

export async function syncStorageToMongo(): Promise<void> {
  try {
    const userCount = await UserModel.countDocuments();
    console.log(`[Mongo Sync] Current users in MongoDB Atlas: ${userCount}`);

    const localUsers = StoreService.getUsers();
    for (const u of localUsers) {
      const isOwnerAdmin = u.email.toLowerCase() === 'yashsinghal6244@gmail.com';
      await UserModel.findOneAndUpdate(
        { email: u.email.toLowerCase() },
        {
          email: u.email.toLowerCase(),
          passwordHash: u.passwordHash,
          name: u.name,
          collegeName: u.collegeName || '',
          phone: u.phone || '',
          role: isOwnerAdmin ? 'admin' : (u.role || 'candidate'),
          telegramChatId: u.telegramChatId || '',
          telegramUsername: u.telegramUsername || '',
          lastLoginAt: u.lastLoginAt ? new Date(u.lastLoginAt) : new Date()
        },
        { upsert: true, returnDocument: 'after' }
      );
    }

    const existingMongoProfiles = await ProfileModel.countDocuments();
    if (existingMongoProfiles === 0) {
      const localProfiles = StoreService.getProfiles();
      for (const p of localProfiles) {
        if (!p.id) continue;
        await ProfileModel.findOneAndUpdate(
          { profileName: p.profileName, ownerEmail: (p.ownerEmail || 'yashsinghal6244@gmail.com').toLowerCase() },
          {
            ownerId: p.ownerId || 'admin_yasharth',
            ownerEmail: (p.ownerEmail || 'yashsinghal6244@gmail.com').toLowerCase(),
            profileName: p.profileName,
            fileName: p.fileName || 'Resume.pdf',
            filePath: p.filePath || '',
            name: p.name,
            email: p.email,
            phone: p.phone || '',
            location: p.location || 'India / Remote',
            targetRoles: p.targetRoles || [],
            coreSkills: p.coreSkills || [],
            extracurriculars: p.extracurriculars || [],
            interests: p.interests || [],
            minHourlyRate: p.minHourlyRate || 20,
            monthlyEarningGoal: p.monthlyEarningGoal || 25000,
            currentMonthlyEarnings: p.currentMonthlyEarnings || 0,
            githubUrl: p.githubUrl || '',
            linkedinUrl: p.linkedinUrl || '',
            portfolioUrl: p.portfolioUrl || '',
            resumeSummary: p.resumeSummary || '',
            resumeText: p.resumeText || '',
            experienceLevel: p.experienceLevel || 'Entry / Fresher',
            preferredWorkplace: p.preferredWorkplace || 'all',
            preferredLocation: p.preferredLocation || 'Nearby / Delhi-NCR',
            collegeName: p.collegeName || ''
          },
          { upsert: true, returnDocument: 'after' }
        );
      }
    }

    const localApps = StoreService.getApplications();
    for (const a of localApps) {
      if (!a.jobId) continue;
      const ownerId = a.ownerId || 'admin_yasharth';
      const ownerEmail = (a.ownerEmail || 'yashsinghal6244@gmail.com').toLowerCase();
      await ApplicationModel.findOneAndUpdate(
        { ownerId, jobId: a.jobId },
        {
          ownerId,
          ownerEmail,
          jobId: a.jobId,
          jobTitle: a.jobTitle,
          company: a.company,
          directApplyUrl: a.directApplyUrl || '#',
          status: a.status || 'will-apply',
          appliedDate: a.appliedDate || new Date().toISOString(),
          type: a.type || 'full-time',
          salary: a.salary || '',
          notes: a.notes || '',
          coldEmailSent: !!a.coldEmailSent
        },
        { upsert: true, returnDocument: 'after' }
      );
    }

    console.log('✅ [Mongo Sync] Initial sync to MongoDB Atlas completed successfully!');
  } catch (err: any) {
    console.error('⚠️ [Mongo Sync Error]:', err.message);
  }
}

export async function loadUsersFromMongo(): Promise<void> {
  try {
    const mongoUsers = await UserModel.find({});
    for (const mu of mongoUsers) {
      StoreService.saveUser({
        id: (mu._id as any).toString(),
        email: mu.email,
        passwordHash: mu.passwordHash,
        name: mu.name,
        collegeName: mu.collegeName || '',
        phone: mu.phone || '',
        role: mu.role || (mu.email === 'yashsinghal6244@gmail.com' ? 'admin' : 'candidate'),
        telegramChatId: mu.telegramChatId || '',
        telegramUsername: mu.telegramUsername || '',
        createdAt: mu.createdAt ? mu.createdAt.toISOString() : new Date().toISOString(),
        lastLoginAt: mu.lastLoginAt ? mu.lastLoginAt.toISOString() : new Date().toISOString()
      });
    }

    const mongoProfiles = await ProfileModel.find({});
    for (const mp of mongoProfiles) {
      StoreService.createProfileForUser({
        profileName: mp.profileName,
        fileName: mp.fileName || 'Resume.pdf',
        filePath: mp.filePath || '',
        name: mp.name,
        email: mp.email,
        phone: mp.phone || '',
        location: mp.location || 'India / Remote',
        targetRoles: mp.targetRoles || [],
        coreSkills: mp.coreSkills || [],
        extracurriculars: mp.extracurriculars || [],
        interests: mp.interests || [],
        minHourlyRate: mp.minHourlyRate || 20,
        monthlyEarningGoal: mp.monthlyEarningGoal || 25000,
        currentMonthlyEarnings: mp.currentMonthlyEarnings || 0,
        githubUrl: mp.githubUrl || '',
        linkedinUrl: mp.linkedinUrl || '',
        portfolioUrl: mp.portfolioUrl || '',
        resumeSummary: mp.resumeSummary || '',
        resumeText: mp.resumeText || '',
        experienceLevel: mp.experienceLevel as any || 'Entry / Fresher',
        preferredWorkplace: mp.preferredWorkplace as any || 'all',
        preferredLocation: mp.preferredLocation || 'Nearby / Delhi-NCR',
        collegeName: mp.collegeName || ''
      }, {
        id: mp.ownerId,
        email: mp.ownerEmail,
        name: mp.name,
        collegeName: mp.collegeName || '',
        passwordHash: '',
        createdAt: '',
        lastLoginAt: ''
      });
    }

    const mongoApps = await ApplicationModel.find({});
    for (const ma of mongoApps) {
      StoreService.addApplicationForUser({
        jobId: ma.jobId,
        jobTitle: ma.jobTitle,
        company: ma.company,
        directApplyUrl: ma.directApplyUrl,
        status: ma.status as any || 'will-apply',
        appliedDate: ma.appliedDate || new Date().toISOString(),
        type: ma.type as any || 'full-time',
        salary: ma.salary || '',
        notes: ma.notes || '',
        coldEmailSent: ma.coldEmailSent
      }, {
        id: ma.ownerId,
        email: ma.ownerEmail,
        name: '',
        collegeName: '',
        passwordHash: '',
        createdAt: '',
        lastLoginAt: ''
      });
    }

    console.log(`✅ [Mongo Sync] Loaded ${mongoUsers.length} users, ${mongoProfiles.length} profiles, and ${mongoApps.length} applications from MongoDB Atlas.`);
  } catch (err: any) {
    console.error('⚠️ [Mongo Load Error]:', err.message);
  }
}
