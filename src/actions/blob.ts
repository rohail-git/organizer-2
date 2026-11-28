"use server";

import { del, list, put } from "@vercel/blob";
import { revalidatePath } from "next/cache";
import {
  BUCKETS,
  type BucketValue,
  type ImageFile,
  sanitizeFolderName,
} from "@/lib/utils";
import { requireAuth } from "./auth";

const SOURCE_PREFIX = "source/";
const FEMALE_NSFW_PREFIX = "female-nsfw/";
const MALE_SFW_PREFIX = "male-sfw/";

function getPrefix(bucket: BucketValue): string {
  switch (bucket) {
    case "source":
      return SOURCE_PREFIX;
    case "female-nsfw":
      return FEMALE_NSFW_PREFIX;
    case "male-sfw":
      return MALE_SFW_PREFIX;
  }
}

function parsePathname(pathname: string): { bucket: BucketValue; folder?: string; filename: string } {
  if (pathname.startsWith(SOURCE_PREFIX)) {
    const rest = pathname.slice(SOURCE_PREFIX.length);
    const idx = rest.indexOf("/");
    if (idx === -1) return { bucket: "source", filename: rest };
    return { bucket: "source", folder: rest.slice(0, idx), filename: rest.slice(idx + 1) };
  }
  if (pathname.startsWith(FEMALE_NSFW_PREFIX)) {
    const rest = pathname.slice(FEMALE_NSFW_PREFIX.length);
    const idx = rest.indexOf("/");
    if (idx === -1) return { bucket: "female-nsfw", filename: rest };
    return { bucket: "female-nsfw", folder: rest.slice(0, idx), filename: rest.slice(idx + 1) };
  }
  if (pathname.startsWith(MALE_SFW_PREFIX)) {
    const rest = pathname.slice(MALE_SFW_PREFIX.length);
    const idx = rest.indexOf("/");
    if (idx === -1) return { bucket: "male-sfw", filename: rest };
    return { bucket: "male-sfw", folder: rest.slice(0, idx), filename: rest.slice(idx + 1) };
  }
  return { bucket: "source", filename: pathname };
}

export async function listImages(bucket?: BucketValue): Promise<ImageFile[]> {
  await requireAuth();
  const blobs = await list({ prefix: bucket ? getPrefix(bucket) : undefined });
  return blobs.blobs.map((blob) => {
    const parsed = parsePathname(blob.pathname);
    return {
      pathname: blob.pathname,
      url: blob.url,
      size: blob.size ?? 0,
      uploadedAt: blob.uploadedAt.toISOString(),
      bucket: parsed.bucket,
      folder: parsed.folder,
    };
  });
}

export async function listSourceImages(): Promise<ImageFile[]> {
  await requireAuth();
  return listImages("source");
}

export async function listTargetImages(bucket: "female-nsfw" | "male-sfw"): Promise<ImageFile[]> {
  await requireAuth();
  return listImages(bucket);
}

export async function uploadToSource(files: File[]): Promise<{ uploaded: ImageFile[]; failed: { name: string; error: string }[] }> {
  await requireAuth();
  const uploaded: ImageFile[] = [];
  const failed: { name: string; error: string }[] = [];
  
  for (const file of files) {
    try {
      const pathname = `${SOURCE_PREFIX}${file.name}`;
      const blob = await put(pathname, file, { access: "public", addRandomSuffix: true });
      uploaded.push({
        pathname: blob.pathname,
        url: blob.url,
        size: file.size,
        uploadedAt: new Date().toISOString(),
        bucket: "source",
      });
    } catch (error) {
      failed.push({ name: file.name, error: error instanceof Error ? error.message : "Upload failed" });
    }
  }
  revalidatePath("/");
  return { uploaded, failed };
}

export async function moveImage(
  sourcePathname: string,
  targetBucket: "female-nsfw" | "male-sfw",
  folderName: string
): Promise<ImageFile> {
  await requireAuth();
  if (!sourcePathname.startsWith(SOURCE_PREFIX)) throw new Error("Invalid source path");
  if (targetBucket !== "female-nsfw" && targetBucket !== "male-sfw") throw new Error("Invalid target bucket");

  const sourceBlob = await list({ prefix: sourcePathname });
  if (sourceBlob.blobs.length === 0) throw new Error("Source image not found");

  const sourceUrl = sourceBlob.blobs[0].url;
  const response = await fetch(sourceUrl);
  if (!response.ok) throw new Error("Failed to fetch source image");
  const fileBlob = await response.blob();

  const cleanFolder = sanitizeFolderName(folderName);
  const targetPathname = `${getPrefix(targetBucket)}${cleanFolder}/${sourcePathname.split("/").pop()}`;

  const newBlob = await put(targetPathname, fileBlob, { access: "public", addRandomSuffix: false });
  await del(sourcePathname);

  revalidatePath("/");
  return {
    pathname: newBlob.pathname,
    url: newBlob.url,
    size: fileBlob.size,
    uploadedAt: new Date().toISOString(),
    bucket: targetBucket,
    folder: cleanFolder,
  };
}

export async function moveImagesBatch(
  sourcePathnames: string[],
  targetBucket: "female-nsfw" | "male-sfw",
  folderName: string
): Promise<{ moved: number; failed: string[] }> {
  await requireAuth();
  
  if (targetBucket !== "female-nsfw" && targetBucket !== "male-sfw") throw new Error("Invalid target bucket");
  for (const p of sourcePathnames) {
    if (!p.startsWith(SOURCE_PREFIX)) throw new Error("Invalid source path: " + p);
  }

  const cleanFolder = sanitizeFolderName(folderName);
  const targetPrefix = getPrefix(targetBucket);
  
  // Phase 1: Copy all images to target (don't delete sources yet)
  const copyResults = await Promise.allSettled(
    sourcePathnames.map(async (sourcePathname) => {
      const sourceBlob = await list({ prefix: sourcePathname });
      if (sourceBlob.blobs.length === 0) throw new Error("Source image not found: " + sourcePathname);
      
      const sourceUrl = sourceBlob.blobs[0].url;
      const response = await fetch(sourceUrl);
      if (!response.ok) throw new Error("Failed to fetch source image: " + sourcePathname);
      
      const fileBlob = await response.blob();
      const targetPathname = `${targetPrefix}${cleanFolder}/${sourcePathname.split("/").pop()}`;
      await put(targetPathname, fileBlob, { access: "public", addRandomSuffix: false });
      return { sourcePathname, targetPathname };
    })
  );

  // Phase 2: Verify all copies succeeded, then delete sources
  const moved: string[] = [];
  const failed: string[] = [];
  
  for (let i = 0; i < copyResults.length; i++) {
    const result = copyResults[i];
    const sourcePathname = sourcePathnames[i];
    
    if (result.status === "fulfilled") {
      moved.push(sourcePathname);
    } else {
      failed.push(sourcePathname);
    }
  }

  // Only delete sources for successfully copied images
  if (moved.length > 0) {
    await Promise.allSettled(moved.map((p) => del(p)));
  }

  // If any failed, we could optionally clean up the copied targets
  // but for now we leave them to avoid compounding errors
  
  revalidatePath("/");
  return { moved: moved.length, failed };
}

export async function deleteImage(pathname: string): Promise<void> {
  await requireAuth();
  await del(pathname);
  revalidatePath("/");
}

export async function getFolders(bucket: "female-nsfw" | "male-sfw"): Promise<string[]> {
  await requireAuth();
  const images = await listImages(bucket);
  const folders = new Set<string>();
  for (const img of images) {
    if (img.folder) folders.add(img.folder);
  }
  return Array.from(folders).sort();
}

export async function getCollections(): Promise<{
  source: ImageFile[];
  femaleNsfw: ImageFile[];
  maleSfw: ImageFile[];
}> {
  await requireAuth();
  const [source, femaleNsfw, maleSfw] = await Promise.all([
    listImages("source"),
    listImages("female-nsfw"),
    listImages("male-sfw"),
  ]);
  return { source, femaleNsfw, maleSfw };
}