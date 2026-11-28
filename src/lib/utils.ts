import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const BUCKETS = {
  SOURCE: "source",
  FEMALE_NSFW: "female-nsfw",
  MALE_SFW: "male-sfw",
} as const;

export type BucketKey = keyof typeof BUCKETS;
export type BucketValue = (typeof BUCKETS)[BucketKey];

export const BUCKET_LABELS: Record<BucketValue, string> = {
  source: "Unsorted Source",
  "female-nsfw": "Female / NSFW",
  "male-sfw": "Male / SFW",
};

export const BUCKET_COLORS: Record<BucketValue, string> = {
  source: "bg-slate-700/50",
  "female-nsfw": "bg-pink-600/20 border-pink-500/30",
  "male-sfw": "bg-blue-600/20 border-blue-500/30",
};

export const BUCKET_TEXT_COLORS: Record<BucketValue, string> = {
  source: "text-slate-300",
  "female-nsfw": "text-pink-300",
  "male-sfw": "text-blue-300",
};

export interface ImageFile {
  pathname: string;
  url: string;
  size: number;
  uploadedAt: string;
  bucket: BucketValue;
  folder?: string;
}

export interface Collection {
  bucket: BucketValue;
  folder: string;
  count: number;
  exists: boolean;
  sampleUrls: string[];
  score: number;
}

export interface ClassificationResult {
  bucket: "FEMALE_NSFW" | "MALE_SFW";
  folder_name: string;
  reason: string;
}

export const IMAGE_EXTS = [".jpg", ".jpeg", ".png", ".webp", ".gif"] as const;

export function sanitizeFolderName(name: string): string {
  const cleaned = name
    .replace(/[\\/:*?"<>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.slice(0, 80) || "General";
}

export function getBucketFromClassification(
  bucket: "FEMALE_NSFW" | "MALE_SFW"
): BucketValue {
  return bucket === "FEMALE_NSFW" ? "female-nsfw" : "male-sfw";
}