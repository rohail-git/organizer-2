"use server";

import { del, list, put } from "@vercel/blob";
import { revalidatePath } from "next/cache";
import {
  BUCKETS,
  type BucketValue,
  type ImageFile,
  sanitizeFolderName,
} from "@/lib/utils";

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
  return listImages("source");
}

export async function listTargetImages(bucket: "female-nsfw" | "male-sfw"): Promise<ImageFile[]> {
  return listImages(bucket);
}

export async function uploadToSource(files: File[]): Promise<{ uploaded: ImageFile[]; failed: { name: string; error: string }[] }> {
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
  const cleanFolder = sanitizeFolderName(folderName);
  const results = await Promise.allSettled(
    sourcePathnames.map(async (sourcePathname) => {
      const sourceBlob = await list({ prefix: sourcePathname });
      if (sourceBlob.blobs.length === 0) throw new Error("Source image not found");
      
      const sourceUrl = sourceBlob.blobs[0].url;
      const response = await fetch(sourceUrl);
      if (!response.ok) throw new Error("Failed to fetch source image");
      
      const fileBlob = await response.blob();
      const targetPathname = `${getPrefix(targetBucket)}${cleanFolder}/${sourcePathname.split("/").pop()}`;
      await put(targetPathname, fileBlob, { access: "public", addRandomSuffix: false });
      await del(sourcePathname);
      return sourcePathname;
    })
  );

  let moved = 0;
  const failed: string[] = [];
  
  results.forEach((result, index) => {
    if (result.status === "fulfilled") {
      moved++;
    } else {
      failed.push(sourcePathnames[index]);
    }
  });
  
  revalidatePath("/");
  return { moved, failed };
}

export async function deleteImage(pathname: string): Promise<void> {
  await del(pathname);
  revalidatePath("/");
}

export async function getFolders(bucket: "female-nsfw" | "male-sfw"): Promise<string[]> {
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
  const [source, femaleNsfw, maleSfw] = await Promise.all([
    listImages("source"),
    listImages("female-nsfw"),
    listImages("male-sfw"),
  ]);
  return { source, femaleNsfw, maleSfw };
}