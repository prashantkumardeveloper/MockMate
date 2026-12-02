import mongoose, { Schema, type Document, type Model } from "mongoose";
import type { ResumeAnalysis } from "@/types";

export interface IResume extends Document {
  userId: mongoose.Types.ObjectId;
  fileName: string;
  fileSize: number;
  rawText: string;
  analysis: ResumeAnalysis;
  createdAt: Date;
  updatedAt: Date;
}

const ResumeSchema = new Schema<IResume>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    fileName: {
      type: String,
      required: true,
      trim: true,
    },
    fileSize: {
      type: Number,
      required: true,
    },
    rawText: {
      type: String,
      required: true,
    },
    analysis: {
      summary: { type: String, required: true },
      atsScore: { type: Number, required: true, min: 0, max: 100 },
      skills: {
        technical: { type: [String], default: [] },
        tools: { type: [String], default: [] },
        soft: { type: [String], default: [] },
      },
      experience: [
        {
          role: { type: String, required: true },
          company: { type: String, required: true },
          duration: { type: String, default: "" },
          highlights: { type: [String], default: [] },
        },
      ],
      projects: [
        {
          name: { type: String, required: true },
          techStack: { type: [String], default: [] },
          description: { type: String, default: "" },
        },
      ],
      education: [
        {
          degree: { type: String, required: true },
          institution: { type: String, required: true },
          year: { type: String, default: "" },
        },
      ],
      strengths: { type: [String], default: [] },
      gaps: { type: [String], default: [] },
      recommendedRoles: { type: [String], default: [] },
    },
  },
  { timestamps: true }
);

ResumeSchema.index({ userId: 1, createdAt: -1 });

export const Resume: Model<IResume> =
  mongoose.models.Resume || mongoose.model<IResume>("Resume", ResumeSchema);
