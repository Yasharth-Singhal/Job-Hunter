import mongoose, { Schema, Document } from 'mongoose';

export interface IInterviewSessionDocument extends Document {
  userId?: mongoose.Types.ObjectId | string;
  ownerEmail: string;
  candidateName: string;
  jobId: string;
  jobTitle: string;
  company: string;
  avgScore: number;
  trustScore: number;
  proctorLogs: Array<{
    timestamp: string;
    type: string;
    message: string;
  }>;
  qaResults: Array<{
    question: string;
    type: string;
    candidateAnswer: string;
    score?: number;
    feedback?: string;
    recommendation?: string;
  }>;
  createdAt: Date;
}

const InterviewSessionSchema = new Schema<IInterviewSessionDocument>({
  userId: { type: Schema.Types.Mixed, index: true },
  ownerEmail: { type: String, required: true, lowercase: true, index: true },
  candidateName: { type: String, required: true },
  jobId: { type: String, default: '' },
  jobTitle: { type: String, required: true },
  company: { type: String, required: true },
  avgScore: { type: Number, required: true },
  trustScore: { type: Number, required: true },
  proctorLogs: [
    new Schema({
      timestamp: { type: String },
      type: { type: String },
      message: { type: String }
    }, { _id: false })
  ],
  qaResults: [
    new Schema({
      question: { type: String },
      type: { type: String },
      candidateAnswer: { type: String },
      score: { type: Number },
      feedback: { type: String },
      recommendation: { type: String }
    }, { _id: false })
  ],
  createdAt: { type: Date, default: Date.now }
});

export const InterviewSessionModel = mongoose.model<IInterviewSessionDocument>('InterviewSession', InterviewSessionSchema);
