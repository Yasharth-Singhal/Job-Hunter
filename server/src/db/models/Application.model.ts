import mongoose, { Schema, Document } from 'mongoose';

export interface IApplicationDocument extends Document {
  ownerId: string;
  ownerEmail: string;
  jobId: string;
  jobTitle: string;
  company: string;
  directApplyUrl: string;
  status: 'discovered' | 'bookmarked' | 'will-apply' | 'applied' | 'cold-emailed' | 'interviewing' | 'rejected' | 'offer';
  appliedDate: string;
  type: 'full-time' | 'wfh-gig';
  salary?: string;
  notes: string;
  coldEmailSent?: boolean;
  followUpDue?: string;
  followUpCount?: number;
}

const ApplicationSchema = new Schema<IApplicationDocument>({
  ownerId: { type: String, required: true, index: true },
  ownerEmail: { type: String, required: true, lowercase: true, index: true },
  jobId: { type: String, required: true },
  jobTitle: { type: String, required: true },
  company: { type: String, required: true },
  directApplyUrl: { type: String, required: true },
  status: { 
    type: String, 
    enum: ['discovered', 'bookmarked', 'will-apply', 'applied', 'cold-emailed', 'interviewing', 'rejected', 'offer'], 
    default: 'will-apply' 
  },
  appliedDate: { type: String, default: () => new Date().toISOString() },
  type: { type: String, enum: ['full-time', 'wfh-gig'], default: 'full-time' },
  salary: { type: String, default: '' },
  notes: { type: String, default: '' },
  coldEmailSent: { type: Boolean, default: false },
  followUpDue: { type: String },
  followUpCount: { type: Number, default: 0 }
});

// Ensure a user doesn't duplicate the same job in their tracker
ApplicationSchema.index({ ownerId: 1, jobId: 1 }, { unique: true });

export const ApplicationModel = mongoose.model<IApplicationDocument>('Application', ApplicationSchema);
