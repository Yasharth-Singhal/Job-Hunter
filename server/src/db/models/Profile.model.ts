import mongoose, { Schema, Document } from 'mongoose';

export interface IProfileDocument extends Document {
  ownerId: string;
  ownerEmail: string;
  profileName: string;
  fileName: string;
  filePath: string;
  uploadedAt: string;
  name: string;
  email: string;
  phone: string;
  location: string;
  targetRoles: string[];
  coreSkills: string[];
  extracurriculars: string[];
  interests: string[];
  minHourlyRate: number;
  monthlyEarningGoal?: number;
  currentMonthlyEarnings?: number;
  githubUrl: string;
  linkedinUrl: string;
  portfolioUrl: string;
  resumeSummary: string;
  resumeText: string;
  experienceLevel: 'Entry / Fresher' | 'Junior (1-2 yrs)' | 'Mid-level (3-5 yrs)' | 'Senior';
  preferredWorkplace: string;
  preferredLocation: string;
  collegeName?: string;
  isActive: boolean;
}

const ProfileSchema = new Schema<IProfileDocument>({
  ownerId: { type: String, required: true, index: true },
  ownerEmail: { type: String, required: true, lowercase: true, index: true },
  profileName: { type: String, required: true },
  fileName: { type: String, default: 'Resume.pdf' },
  filePath: { type: String, default: '' },
  uploadedAt: { type: String, default: () => new Date().toISOString() },
  name: { type: String, required: true },
  email: { type: String, required: true },
  phone: { type: String, default: '' },
  location: { type: String, default: 'India / Remote' },
  targetRoles: [{ type: String }],
  coreSkills: [{ type: String }],
  extracurriculars: [{ type: String }],
  interests: [{ type: String }],
  minHourlyRate: { type: Number, default: 20 },
  monthlyEarningGoal: { type: Number, default: 25000 },
  currentMonthlyEarnings: { type: Number, default: 0 },
  githubUrl: { type: String, default: '' },
  linkedinUrl: { type: String, default: '' },
  portfolioUrl: { type: String, default: '' },
  resumeSummary: { type: String, default: '' },
  resumeText: { type: String, default: '' },
  experienceLevel: { type: String, enum: ['Entry / Fresher', 'Junior (1-2 yrs)', 'Mid-level (3-5 yrs)', 'Senior'], default: 'Entry / Fresher' },
  preferredWorkplace: { type: String, default: 'all' },
  preferredLocation: { type: String, default: 'Nearby / Delhi-NCR' },
  collegeName: { type: String, default: '' },
  isActive: { type: Boolean, default: true }
});

export const ProfileModel = mongoose.model<IProfileDocument>('Profile', ProfileSchema);
