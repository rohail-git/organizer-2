"use server";

import { generateObject } from "ai";
import { google } from "@ai-sdk/google";
import { z } from "zod";
import {
  type ClassificationResult,
  getBucketFromClassification,
  sanitizeFolderName,
} from "@/lib/utils";
import { list } from "@vercel/blob";

const ClassificationSchema = z.object({
  bucket: z.enum(["FEMALE_NSFW", "MALE_SFW"]),
  folder_name: z.string().min(1).max(80),
  reason: z.string().max(200),
});

type ClassificationInput = z.infer<typeof ClassificationSchema>;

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
  return `Analyze this image and return JSON matching the schema.

Rules (strict priority):
1. If the image is NSFW (explicit sexual content, nudity, pornographic), bucket MUST be "FEMALE_NSFW" regardless of subject gender.
2. If SFW and has a prominent female main subject, bucket is "FEMALE_NSFW".
3. If SFW and has a prominent male main subject, bucket is "MALE_SFW".
4. Return a SINGLE flat folder_name with NO slashes or nested folders. Sole characters sit beside franchise folders as siblings (e.g., "DC Comics" and "Wonder Woman DC" are separate sibling folders).
5. Prefer reusing an existing folder from the chosen bucket if it matches accurately.

Existing Female/NSFW folders: ${femaleFolders.join(", ") || "(none)"}
Existing Male/SFW folders: ${maleFolders.join(", ") || "(none)"}

Be concise. The reason should be one short sentence explaining the classification.`;
}

export async function classifyImage(imageUrl: string): Promise<ClassificationResult> {
  const [femaleFolders, maleFolders] = await Promise.all([
    getExistingFolders("female-nsfw"),
    getExistingFolders("male-sfw"),
  ]);

  const prompt = buildPrompt(femaleFolders, maleFolders);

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
}

export async function classifyImagesBatch(
  imageUrls: string[]
): Promise<ClassificationResult[]> {
  const [femaleFolders, maleFolders] = await Promise.all([
    getExistingFolders("female-nsfw"),
    getExistingFolders("male-sfw"),
  ]);

  const prompt = buildPrompt(femaleFolders, maleFolders);

  const results = await Promise.all(
    imageUrls.map(async (url) => {
      try {
        const { object } = await generateObject({
          model: google("gemini-2.5-flash"),
          schema: ClassificationSchema,
          messages: [
            {
              role: "user",
              content: [
                { type: "text", text: prompt },
                { type: "image", image: url },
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
      } catch {
        return {
          bucket: "FEMALE_NSFW" as const,
          folder_name: "General",
          reason: "Classification failed, using fallback",
        };
      }
    })
  );

  return results;
}

export async function getCollectionStats(): Promise<{
  sourceCount: number;
  femaleNsfwCount: number;
  maleSfwCount: number;
  femaleFolders: string[];
  maleFolders: string[];
}> {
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