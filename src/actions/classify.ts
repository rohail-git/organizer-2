"use server";

import { generateObject } from "ai";
import { google } from "@ai-sdk/google";
import { z } from "zod";
import {
  type ClassificationResult,
  sanitizeFolderName,
} from "@/lib/utils";
import { list } from "@vercel/blob";
import { requireAuth } from "./auth";

const ClassificationSchema = z.object({
  bucket: z.enum(["FEMALE_NSFW", "MALE_SFW"]),
  folder_name: z.string().min(1).max(80),
  reason: z.string().max(200),
});

const CONCURRENCY_LIMIT = 3;

function escapePromptValue(value: string): string {
  return value.replace(/[`$\\]/g, "\\$&");
}

async function getExistingFolders(bucket: "female-nsfw" | "male-sfw"): Promise<string[]> {
  const blobs = await list({ prefix: bucket === "female-nsfw" ? "female-nsfw/" : "male-sfw/" });
  const folders = new Set<string>();
  for (const blob of blobs.blobs) {
    const rest = blob.pathname.split("/").slice(1).join("/");
    const idx = rest.indexOf("/");
    if (idx !== -1) {
      folders.add(rest.slice(0, idx));
    }
  }
  return Array.from(folders).sort();
}

function buildPrompt(
  femaleFolders: string[],
  maleFolders: string[]
): string {
  const safeFemale = femaleFolders.map(escapePromptValue).join(", ") || "(none)";
  const safeMale = maleFolders.map(escapePromptValue).join(", ") || "(none)";
  
  return `Analyze this image and return JSON matching the schema.

Rules (strict priority):
1. If the image is NSFW (explicit sexual content, nudity, pornographic), bucket MUST be "FEMALE_NSFW" regardless of subject gender.
2. If SFW and has a prominent female main subject, bucket is "FEMALE_NSFW".
3. If SFW and has a prominent male main subject, bucket is "MALE_SFW".
4. Return a SINGLE flat folder_name with NO slashes or nested folders. Sole characters sit beside franchise folders as siblings (e.g., "DC Comics" and "Wonder Woman DC" are separate sibling folders).
5. Prefer reusing an existing folder from the chosen bucket if it matches accurately.

Existing Female/NSFW folders: ${safeFemale}
Existing Male/SFW folders: ${safeMale}

Be concise. The reason should be one short sentence explaining the classification.`;
}

async function classifySingle(imageUrl: string, prompt: string): Promise<ClassificationResult> {
  try {
    const { object } = await generateObject({
      model: google("gemini-2.5-flash"),
      schema: ClassificationSchema,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: prompt },
            { type: "image", image: imageUrl },
          ],
        },
      ],
      temperature: 0.1,
    });
    return {
      bucket: object.bucket,
      folder_name: sanitizeFolderName(object.folder_name),
      reason: object.reason,
    };
  } catch (error) {
    console.error("Classification error:", error);
    return {
      bucket: "FEMALE_NSFW" as const,
      folder_name: "General",
      reason: "Classification failed: " + (error instanceof Error ? error.message : "Unknown error"),
    };
  }
}

export async function classifyImage(imageUrl: string): Promise<ClassificationResult> {
  await requireAuth();
  const [femaleFolders, maleFolders] = await Promise.all([
    getExistingFolders("female-nsfw"),
    getExistingFolders("male-sfw"),
  ]);

  const prompt = buildPrompt(femaleFolders, maleFolders);
  return classifySingle(imageUrl, prompt);
}

export async function classifyImagesBatch(
  imageUrls: string[]
): Promise<ClassificationResult[]> {
  await requireAuth();
  const [femaleFolders, maleFolders] = await Promise.all([
    getExistingFolders("female-nsfw"),
    getExistingFolders("male-sfw"),
  ]);

  const prompt = buildPrompt(femaleFolders, maleFolders);
  const results: ClassificationResult[] = [];

  for (let i = 0; i < imageUrls.length; i += CONCURRENCY_LIMIT) {
    const batch = imageUrls.slice(i, i + CONCURRENCY_LIMIT);
    const batchResults = await Promise.all(batch.map((url) => classifySingle(url, prompt)));
    results.push(...batchResults);
  }

  return results;
}

export async function getCollectionStats(): Promise<{
  sourceCount: number;
  femaleNsfwCount: number;
  maleSfwCount: number;
  femaleFolders: string[];
  maleFolders: string[];
}> {
  await requireAuth();
  const [sourceBlobs, femaleBlobs, maleBlobs] = await Promise.all([
    list({ prefix: "source/" }),
    list({ prefix: "female-nsfw/" }),
    list({ prefix: "male-sfw/" }),
  ]);

  const femaleFolders = new Set<string>();
  for (const blob of femaleBlobs.blobs) {
    const rest = blob.pathname.split("/").slice(1).join("/");
    const idx = rest.indexOf("/");
    if (idx !== -1) femaleFolders.add(rest.slice(0, idx));
  }

  const maleFolders = new Set<string>();
  for (const blob of maleBlobs.blobs) {
    const rest = blob.pathname.split("/").slice(1).join("/");
    const idx = rest.indexOf("/");
    if (idx !== -1) maleFolders.add(rest.slice(0, idx));
  }

  return {
    sourceCount: sourceBlobs.blobs.length,
    femaleNsfwCount: femaleBlobs.blobs.length,
    maleSfwCount: maleBlobs.blobs.length,
    femaleFolders: Array.from(femaleFolders).sort(),
    maleFolders: Array.from(maleFolders).sort(),
  };
}