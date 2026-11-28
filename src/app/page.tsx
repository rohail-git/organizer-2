"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import Image from "next/image";
import { Upload, RefreshCw, CheckCheck, Move, FolderOpen, Sparkles, Zap, Trash2 } from "lucide-react";
// Trash2 reserved for future delete functionality
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Select } from "@/components/ui/Select";
import { Input } from "@/components/ui/Input";
import { ImageGrid } from "@/components/ImageGrid";
import { CollectionsPanel } from "@/components/CollectionsPanel";
import { ImagePreviewModal } from "@/components/ImagePreviewModal";
import { cn, getBucketFromClassification } from "@/lib/utils";
import type { ImageFile, Collection, ClassificationResult, BucketValue } from "@/lib/utils";
import {
  uploadToSource,
  moveImage,
  moveImagesBatch,
  getFolders,
  getCollections,
} from "@/actions/blob";
import { classifyImage, classifyImagesBatch, getCollectionStats } from "@/actions/classify";
import { logoutAction } from "@/actions/auth";

export default function ImageSorterPage() {
  // State
  const [sourceImages, setSourceImages] = useState<ImageFile[]>([]);
  const [femaleImages, setFemaleImages] = useState<ImageFile[]>([]);
  const [maleImages, setMaleImages] = useState<ImageFile[]>([]);
  const [selectedImages, setSelectedImages] = useState<Set<string>>(new Set());
  const [isProcessing, setIsProcessing] = useState<Set<string>>(new Set());
  const [classifications, setClassifications] = useState<Map<string, ClassificationResult>>(new Map());
  const [collections, setCollections] = useState<Collection[]>([]);
  const [selectedCollection, setSelectedCollection] = useState<Collection | null>(null);
  const [previewImage, setPreviewImage] = useState<ImageFile | null>(null);
  const [previewIndex, setPreviewIndex] = useState(0);
  const [sortMode, setSortMode] = useState<"relevance" | "count" | "existing">("relevance");
  const [targetBucket, setTargetBucket] = useState<"female-nsfw" | "male-sfw">("female-nsfw");
  const [targetFolder, setTargetFolder] = useState("");
  const [existingFolders, setExistingFolders] = useState<string[]>([]);
  const [stats, setStats] = useState({
    sourceCount: 0,
    femaleNsfwCount: 0,
    maleSfwCount: 0,
    femaleFolders: [] as string[],
    maleFolders: [] as string[],
  });
  const [isLoading, setIsLoading] = useState(true);
  const [showClassifiedOnly, setShowClassifiedOnly] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ loaded: number; total: number } | null>(null);
  const previewIndexRef = useRef(0);

  // Load initial data
  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [collectionsData, statsData, femaleFolders, maleFolders] = await Promise.all([
        getCollections(),
        getCollectionStats(),
        getFolders("female-nsfw"),
        getFolders("male-sfw"),
      ]);

      setSourceImages(collectionsData.source);
      setFemaleImages(collectionsData.femaleNsfw);
      setMaleImages(collectionsData.maleSfw);
      setStats(statsData);
      setExistingFolders(targetBucket === "female-nsfw" ? femaleFolders : maleFolders);

      // Build collections from target images
      const collectionMap = new Map<string, Collection>();
      
      for (const img of [...collectionsData.femaleNsfw, ...collectionsData.maleSfw]) {
        if (!img.folder) continue;
        const key = `${img.bucket}-${img.folder}`;
        const existing = collectionMap.get(key);
        if (existing) {
          existing.count++;
          existing.sampleUrls.push(img.url);
        } else {
          const exists = img.bucket === "female-nsfw" 
            ? statsData.femaleFolders.includes(img.folder)
            : statsData.maleFolders.includes(img.folder);
          collectionMap.set(key, {
            bucket: img.bucket,
            folder: img.folder,
            count: 1,
            exists,
            sampleUrls: [img.url],
            score: exists ? 5 + 1 : 1,
          });
        }
      }
      setCollections(Array.from(collectionMap.values()));
    } catch (error) {
      console.error("Failed to load data:", error);
    } finally {
      setIsLoading(false);
    }
  }, [targetBucket]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Update existing folders when target bucket changes
  useEffect(() => {
    const folders = targetBucket === "female-nsfw" ? stats.femaleFolders : stats.maleFolders;
    setExistingFolders(folders);
    if (!folders.includes(targetFolder)) {
      setTargetFolder(folders[0] || "");
    }
  }, [targetBucket, stats.femaleFolders, stats.maleFolders]);

  // Keep previewIndexRef in sync
  useEffect(() => {
    previewIndexRef.current = previewIndex;
  }, [previewIndex]);

  // Handlers
  const handleToggleSelect = (pathname: string) => {
    setSelectedImages((prev) => {
      const next = new Set(prev);
      if (next.has(pathname)) next.delete(pathname);
      else next.add(pathname);
      return next;
    });
  };

  const handleSelectAll = () => {
    if (selectedImages.size === sourceImages.length) {
      setSelectedImages(new Set());
    } else {
      setSelectedImages(new Set(sourceImages.map((img) => img.pathname)));
    }
  };

  const handleClassify = async (pathname: string) => {
    const image = sourceImages.find((img) => img.pathname === pathname);
    if (!image) return null;

    setIsProcessing((prev) => new Set(prev).add(pathname));
    try {
      const result = await classifyImage(image.url);
      setClassifications((prev) => new Map(prev).set(pathname, result));
      return result;
    } catch (error) {
      console.error("Classification failed:", error);
      return null;
    } finally {
      setIsProcessing((prev) => {
        const next = new Set(prev);
        next.delete(pathname);
        return next;
      });
    }
  };

  const handleClassifySelected = async () => {
    const toClassify = sourceImages.filter((img) => selectedImages.has(img.pathname) && !classifications.has(img.pathname));
    if (toClassify.length === 0) return;

    setIsProcessing((prev) => new Set([...prev, ...toClassify.map((img) => img.pathname)]));
    try {
      const results = await classifyImagesBatch(toClassify.map((img) => img.url));
      const newClassifications = new Map(classifications);
      toClassify.forEach((img, i) => {
        newClassifications.set(img.pathname, results[i]);
      });
      setClassifications(newClassifications);
    } catch (error) {
      console.error("Batch classification failed:", error);
    } finally {
      setIsProcessing((prev) => {
        const next = new Set(prev);
        toClassify.forEach((img) => next.delete(img.pathname));
        return next;
      });
    }
  };

  const handleApprove = async (pathname: string, classification: ClassificationResult) => {
    setIsProcessing((prev) => new Set(prev).add(pathname));
    try {
      const targetBucket = classification.bucket === "FEMALE_NSFW" ? "female-nsfw" : "male-sfw";
      await moveImage(pathname, targetBucket, classification.folder_name);
      
      // Update local state
      setSourceImages((prev) => prev.filter((img) => img.pathname !== pathname));
      setSelectedImages((prev) => { const next = new Set(prev); next.delete(pathname); return next; });
      setClassifications((prev) => { const next = new Map(prev); next.delete(pathname); return next; });
      
      // Refresh data
      loadData();
    } catch (error) {
      console.error("Move failed:", error);
    } finally {
      setIsProcessing((prev) => { const next = new Set(prev); next.delete(pathname); return next; });
    }
  };

  const handleMoveCustom = async (pathname: string, bucket: "female-nsfw" | "male-sfw", folder: string) => {
    setIsProcessing((prev) => new Set(prev).add(pathname));
    try {
      await moveImage(pathname, bucket, folder);
      setSourceImages((prev) => prev.filter((img) => img.pathname !== pathname));
      setSelectedImages((prev) => { const next = new Set(prev); next.delete(pathname); return next; });
      setClassifications((prev) => { const next = new Map(prev); next.delete(pathname); return next; });
      loadData();
    } catch (error) {
      console.error("Custom move failed:", error);
    } finally {
      setIsProcessing((prev) => { const next = new Set(prev); next.delete(pathname); return next; });
    }
  };

  const handleSkip = (pathname: string) => {
    setSelectedImages((prev) => { const next = new Set(prev); next.delete(pathname); return next; });
  };

  const handleMoveSelected = async () => {
    if (selectedImages.size === 0 || !targetFolder.trim()) return;
    const pathnames = Array.from(selectedImages);
    setIsProcessing((prev) => new Set([...prev, ...pathnames]));
    try {
      await moveImagesBatch(pathnames, targetBucket, targetFolder);
      setSourceImages((prev) => prev.filter((img) => !pathnames.includes(img.pathname)));
      setSelectedImages(new Set());
      setClassifications((prev) => {
        const next = new Map(prev);
        pathnames.forEach((p) => next.delete(p));
        return next;
      });
      loadData();
    } catch (error) {
      console.error("Batch move failed:", error);
    } finally {
      setIsProcessing((prev) => { const next = new Set(prev); pathnames.forEach((p) => next.delete(p)); return next; });
    }
  };

  const handleUpload = async (files: File[]) => {
    setUploadProgress({ loaded: 0, total: files.length });
    try {
      await uploadToSource(files);
      loadData();
    } catch (error) {
      console.error("Upload failed:", error);
    } finally {
      setUploadProgress(null);
    }
  };

  const handleFileDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const files = Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith("image/"));
    if (files.length > 0) handleUpload(files);
  };

  const handleLogout = async () => {
    await logoutAction();
  };

  const handlePreview = (image: ImageFile) => {
    const allImages = [...sourceImages, ...femaleImages, ...maleImages];
    const index = allImages.findIndex((img) => img.pathname === image.pathname);
    setPreviewImage(image);
    setPreviewIndex(index);
    previewIndexRef.current = index;
  };

  const handlePreviewClose = () => {
    setPreviewImage(null);
  };

  const handlePreviewNav = (direction: "prev" | "next") => {
    const allImages = [...sourceImages, ...femaleImages, ...maleImages];
    const currentIndex = previewIndexRef.current;
    const newIndex = direction === "prev" ? currentIndex - 1 : currentIndex + 1;
    if (newIndex >= 0 && newIndex < allImages.length) {
      setPreviewImage(allImages[newIndex]);
      setPreviewIndex(newIndex);
      previewIndexRef.current = newIndex;
    }
  };

  const handleSelectCollection = (collection: Collection | null) => {
    setSelectedCollection(collection);
  };

  const handleFilterByCollection = (collection: Collection | null) => {
    setSelectedCollection(collection);
  };

  const handleCreateCollection = (bucket: "female-nsfw" | "male-sfw", folder: string) => {
    setTargetBucket(bucket);
    setTargetFolder(folder);
  };

  // Filter images based on selected collection
  const displayedImages = useMemo(() => {
    if (!selectedCollection) return sourceImages;
    return sourceImages.filter((img) => {
      const classification = classifications.get(img.pathname);
      if (!classification) return true; // Show unclassified images too
      return (
        getBucketFromClassification(classification.bucket) === selectedCollection.bucket &&
        classification.folder_name === selectedCollection.folder
      );
    });
  }, [sourceImages, classifications, selectedCollection]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Header */}
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur-sm sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-pink-600 to-purple-600 flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-100">Smart Image Sorter</h1>
              <p className="text-xs text-slate-500">AI-powered late-night image organization</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Stats */}
            <div className="hidden sm:flex items-center gap-4 text-xs text-slate-400">
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-slate-500" /> Source: {stats.sourceCount}
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-pink-500" /> F/NSFW: {stats.femaleNsfwCount}
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-blue-500" /> M/SFW: {stats.maleSfwCount}
              </span>
            </div>

            {/* Upload */}
            <label className="relative">
              <input
                type="file"
                multiple
                accept="image/*"
                onChange={(e) => e.target.files && handleUpload(Array.from(e.target.files))}
                className="sr-only"
                id="file-upload"
              />
              <Button
                variant="secondary"
                size="sm"
                onClick={() => document.getElementById("file-upload")?.click()}
                disabled={isLoading}
              >
                <Upload className="w-4 h-4" />
                Upload
              </Button>
            </label>

            <Button variant="ghost" size="sm" onClick={loadData} disabled={isLoading} loading={isLoading}>
              <RefreshCw className="w-4 h-4" />
            </Button>

            <Button variant="ghost" size="sm" onClick={handleLogout}>
              Logout
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-4">
        <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr_320px] gap-4 h-[calc(100vh-160px)] min-h-[600px]">
          {/* Left: Collections Panel */}
          <CollectionsPanel
            collections={collections}
            selectedCollection={selectedCollection}
            onSelectCollection={handleSelectCollection}
            onCreateCollection={handleCreateCollection}
            onFilterByCollection={handleFilterByCollection}
            sortMode={sortMode}
            onSortModeChange={setSortMode}
            targetBucket={targetBucket}
            onTargetBucketChange={setTargetBucket}
            targetFolder={targetFolder}
            onTargetFolderChange={setTargetFolder}
            existingFolders={existingFolders}
            disabled={isLoading}
          />

          {/* Center: Image Grid */}
          <div className="flex flex-col min-w-0">
            {/* Toolbar */}
            <Card className="mb-4">
              <CardContent className="p-3">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-2">
                    <Button
                      variant={selectedImages.size === sourceImages.length && sourceImages.length > 0 ? "primary" : "ghost"}
                      size="sm"
                      onClick={handleSelectAll}
                      disabled={sourceImages.length === 0}
                    >
                      {selectedImages.size === sourceImages.length && sourceImages.length > 0 ? (
                        <>
                          <CheckCheck className="w-3 h-3" /> Deselect All
                        </>
                      ) : (
                        <>
                          <CheckCheck className="w-3 h-3" /> Select All ({sourceImages.length})
                        </>
                      )}
                    </Button>
                    
                    {selectedImages.size > 0 && (
                      <>
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={handleClassifySelected}
                          disabled={isLoading}
                          loading={selectedImages.size > 0 && Array.from(selectedImages).some((p) => isProcessing.has(p))}
                        >
                          <Zap className="w-3 h-3" />
                          Classify Selected ({selectedImages.size})
                        </Button>
                        
                        <div className="flex items-center gap-2 border-l border-slate-700 pl-3 ml-2">
                          <Select
                            value={targetBucket}
                            onChange={(e) => setTargetBucket(e.target.value as "female-nsfw" | "male-sfw")}
                            className="w-[160px]"
                          >
                            <option value="female-nsfw">Female / NSFW</option>
                            <option value="male-sfw">Male / SFW</option>
                          </Select>
                          <Input
                            value={targetFolder}
                            onChange={(e) => setTargetFolder(e.target.value)}
                            placeholder="Folder name..."
                            className="w-[180px]"
                          />
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={handleMoveSelected}
                            disabled={!targetFolder.trim() || isLoading}
                          >
                            <Move className="w-3 h-3" />
                            Move Selected
                          </Button>
                        </div>
                      </>
                    )}

                    <div className="flex-1" />
                    
                    <label className="flex items-center gap-2 text-sm text-slate-400 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showClassifiedOnly}
                        onChange={(e) => setShowClassifiedOnly(e.target.checked)}
                        className="w-4 h-4 rounded border-slate-600 bg-slate-800 text-pink-600 focus:ring-pink-500"
                      />
                      Show classified only
                    </label>
                  </div>
                </div>

                {uploadProgress && (
                  <div className="mt-2 flex items-center gap-2 text-xs text-slate-400">
                    <div className="flex-1 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-pink-600 transition-all"
                        style={{ width: `${(uploadProgress.loaded / uploadProgress.total) * 100}%` }}
                      />
                    </div>
                    <span>Uploading {uploadProgress.loaded}/{uploadProgress.total}</span>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Drop Zone / Image Grid */}
            <div
              className="flex-1 overflow-auto"
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleFileDrop}
            >
              {isLoading ? (
                <div className="flex items-center justify-center h-full">
                  <div className="text-center text-slate-500">
                    <div className="animate-spin rounded-full h-10 w-10 border-2 border-pink-500 border-t-transparent mx-auto mb-3" />
                    <p>Loading images...</p>
                  </div>
                </div>
              ) : displayedImages.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-slate-500 p-8">
                  <div className="w-20 h-20 rounded-xl border-2 border-dashed border-slate-700 flex items-center justify-center mb-4">
                    <Upload className="w-8 h-8" />
                  </div>
                  <p className="text-lg font-medium mb-1">No images in source</p>
                  <p className="text-sm">Drag & drop images or click Upload to get started</p>
                </div>
              ) : (
                <ImageGrid
                  images={displayedImages}
                  selectedImages={selectedImages}
                  onToggleSelect={handleToggleSelect}
                  onClassify={handleClassify}
                  onApprove={handleApprove}
                  onMoveCustom={handleMoveCustom}
                  onSkip={handleSkip}
                  onPreview={handlePreview}
                  isProcessing={isProcessing}
                  classifications={classifications}
                  showClassifiedOnly={showClassifiedOnly}
                />
              )}
            </div>
          </div>

          {/* Right: Target Buckets Preview */}
          <div className="space-y-4 overflow-y-auto">
            {/* Female/NSFW Bucket */}
            <Card variant="elevated">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-pink-300">
                    <span className="w-2 h-2 rounded-full bg-pink-500" />
                    Female / NSFW ({stats.femaleNsfwCount})
                  </h3>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                <div className="grid grid-cols-3 gap-1 p-2 max-h-64 overflow-y-auto">
                  {femaleImages.slice(0, 18).map((image) => (
                    <button
                      key={image.pathname}
                      onClick={() => handlePreview(image)}
                      className="aspect-square relative overflow-hidden rounded-lg bg-slate-900 hover:scale-[1.02] transition-transform"
                    >
                      <Image
                        src={image.url}
                        alt=""
                        fill
                        className="object-cover"
                        sizes="33vw"
                      />
                      {image.folder && (
                        <div className="absolute bottom-0 left-0 right-0 bg-black/70 px-1.5 py-1 text-[10px] text-pink-200 truncate">
                          {image.folder}
                        </div>
                      )}
                    </button>
                  ))}
                  {femaleImages.length === 0 && (
                    <div className="col-span-3 flex flex-col items-center justify-center py-8 text-slate-500 text-xs">
                      <FolderOpen className="w-6 h-6 mb-1 opacity-30" />
                      Empty
                    </div>
                  )}
                  {femaleImages.length > 18 && (
                    <div className="col-span-3 flex items-center justify-center py-2 text-xs text-slate-500">
                      +{femaleImages.length - 18} more
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Male/SFW Bucket */}
            <Card variant="elevated">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-blue-300">
                    <span className="w-2 h-2 rounded-full bg-blue-500" />
                    Male / SFW ({stats.maleSfwCount})
                  </h3>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                <div className="grid grid-cols-3 gap-1 p-2 max-h-64 overflow-y-auto">
                  {maleImages.slice(0, 18).map((image) => (
                    <button
                      key={image.pathname}
                      onClick={() => handlePreview(image)}
                      className="aspect-square relative overflow-hidden rounded-lg bg-slate-900 hover:scale-[1.02] transition-transform"
                    >
                      <Image
                        src={image.url}
                        alt=""
                        fill
                        className="object-cover"
                        sizes="33vw"
                      />
                      {image.folder && (
                        <div className="absolute bottom-0 left-0 right-0 bg-black/70 px-1.5 py-1 text-[10px] text-blue-200 truncate">
                          {image.folder}
                        </div>
                      )}
                    </button>
                  ))}
                  {maleImages.length === 0 && (
                    <div className="col-span-3 flex flex-col items-center justify-center py-8 text-slate-500 text-xs">
                      <FolderOpen className="w-6 h-6 mb-1 opacity-30" />
                      Empty
                    </div>
                  )}
                  {maleImages.length > 18 && (
                    <div className="col-span-3 flex items-center justify-center py-2 text-xs text-slate-500">
                      +{maleImages.length - 18} more
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>

      {/* Preview Modal */}
      <ImagePreviewModal
        image={previewImage}
        onClose={handlePreviewClose}
        onPrevious={() => handlePreviewNav("prev")}
        onNext={() => handlePreviewNav("next")}
        hasPrevious={previewIndex > 0}
        hasNext={previewIndex < [...sourceImages, ...femaleImages, ...maleImages].length - 1}
      />
    </div>
  );
}