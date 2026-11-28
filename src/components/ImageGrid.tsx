"use client";

import { useState, useCallback, useEffect } from "react";
import Image from "next/image";
import { Check, X, Move, Eye, MoreVertical } from "lucide-react";
import { Button } from "./ui/Button";
import { Card, CardContent } from "./ui/Card";
import { cn } from "@/lib/utils";
import type { ImageFile, ClassificationResult } from "@/lib/utils";

interface ImageGridProps {
  images: ImageFile[];
  selectedImages: Set<string>;
  onToggleSelect: (pathname: string) => void;
  onClassify: (pathname: string) => Promise<ClassificationResult | null>;
  onApprove: (pathname: string, classification: ClassificationResult) => Promise<void>;
  onMoveCustom: (pathname: string, bucket: "female-nsfw" | "male-sfw", folder: string) => Promise<void>;
  onSkip: (pathname: string) => void;
  onPreview: (image: ImageFile) => void;
  isProcessing: Set<string>;
  classifications: Map<string, ClassificationResult>;
  showClassifiedOnly?: boolean;
}

export function ImageGrid({
  images,
  selectedImages,
  onToggleSelect,
  onClassify,
  onApprove,
  onMoveCustom,
  onSkip,
  onPreview,
  isProcessing,
  classifications,
  showClassifiedOnly = false,
}: ImageGridProps) {
  const [expandedPreview, setExpandedPreview] = useState<ImageFile | null>(null);
  const [customMoveState, setCustomMoveState] = useState<{
    pathname: string;
    bucket: "female-nsfw" | "male-sfw";
    folder: string;
  } | null>(null);

  const filteredImages = showClassifiedOnly
    ? images.filter((img) => classifications.has(img.pathname))
    : images;

  if (filteredImages.length === 0) {
    return (
      <div className="col-span-full flex flex-col items-center justify-center py-16 text-slate-500">
        <div className="text-lg font-medium mb-2">No images found</div>
        <p className="text-sm">Upload images to the source bucket to get started</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
      {filteredImages.map((image) => {
        const isSelected = selectedImages.has(image.pathname);
        const classification = classifications.get(image.pathname);
        const processing = isProcessing.has(image.pathname);
        const hasClassification = !!classification;

        return (
          <div
            key={image.pathname}
            className={cn(
              "relative group",
              isSelected && "ring-2 ring-pink-500/50",
              hasClassification && "opacity-70"
            )}
          >
            <Card variant="elevated" className="h-full flex flex-col overflow-hidden">
              <div className="relative aspect-square overflow-hidden bg-slate-900">
                <button
                  onClick={() => onPreview(image)}
                  className="absolute inset-0 w-full h-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-500"
                  aria-label={`Preview ${image.pathname.split("/").pop()}`}
                >
                  <Image
                    src={image.url}
                    alt={image.pathname.split("/").pop() || "image"}
                    fill
                    className="object-cover transition-transform duration-300 group-hover:scale-105"
                    sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 20vw"
                  />
                </button>

                {/* Selection checkbox */}
                <div className="absolute top-2 left-2 z-10">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleSelect(image.pathname);
                    }}
                    className={cn(
                      "w-5 h-5 rounded border-2 flex items-center justify-center transition-all",
                      isSelected
                        ? "bg-pink-600 border-pink-600 text-white"
                        : "bg-slate-900/80 border-slate-600 text-transparent hover:border-slate-500"
                    )}
                    aria-label={isSelected ? "Deselect" : "Select"}
                  >
                    {isSelected && <Check className="w-3 h-3" />}
                  </button>
                </div>

                {/* Classification badge */}
                {hasClassification && (
                  <div className="absolute top-2 right-2 z-10 flex gap-1">
                    <span
                      className={cn(
                        "px-2 py-0.5 text-xs font-medium rounded-full",
                        classification.bucket === "FEMALE_NSFW"
                          ? "bg-pink-600/90 text-white"
                          : "bg-blue-600/90 text-white"
                      )}
                    >
                      {classification.bucket === "FEMALE_NSFW" ? "F/NSFW" : "M/SFW"}
                    </span>
                    <span className="px-2 py-0.5 text-xs font-medium bg-slate-900/90 text-slate-200 rounded-full truncate max-w-[120px]">
                      {classification.folder_name}
                    </span>
                  </div>
                )}

                {/* Processing overlay */}
                {processing && (
                  <div className="absolute inset-0 bg-black/70 flex items-center justify-center z-20">
                    <div className="text-center text-white">
                      <div className="animate-spin rounded-full h-8 w-8 border-2 border-pink-500 border-t-transparent mx-auto mb-2" />
                      <p className="text-sm">Classifying...</p>
                    </div>
                  </div>
                )}

                {/* Selected overlay */}
                {isSelected && !hasClassification && (
                  <div className="absolute inset-0 bg-pink-600/10 pointer-events-none" />
                )}
              </div>

              <CardContent className="flex-1 p-3 flex flex-col gap-2 min-h-0">
                <p className="text-xs text-slate-400 truncate font-mono">
                  {image.pathname.split("/").pop()}
                </p>

                {hasClassification && classification && (
                  <div className="flex items-center gap-2 text-xs">
                    <span
                      className={cn(
                        "px-1.5 py-0.5 rounded text-[10px] font-medium",
                        classification.bucket === "FEMALE_NSFW"
                          ? "bg-pink-600/30 text-pink-300"
                          : "bg-blue-600/30 text-blue-300"
                      )}
                    >
                      {classification.bucket === "FEMALE_NSFW" ? "Female/NSFW" : "Male/SFW"}
                    </span>
                    <span className="text-slate-300 truncate flex-1">{classification.folder_name}</span>
                  </div>
                )}

                <div className="flex items-center gap-1.5 mt-auto pt-1 border-t border-slate-800">
                  {!hasClassification ? (
                    <>
                      <Button
                        variant="primary"
                        size="sm"
                        className="flex-1"
                        onClick={() => onClassify(image.pathname)}
                        disabled={processing}
                        loading={processing}
                      >
                        Classify
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button
                        variant="primary"
                        size="sm"
                        className="flex-1"
                        onClick={() => onApprove(image.pathname, classification!)}
                        disabled={processing}
                        loading={processing}
                      >
                        <Check className="w-3 h-3" />
                        Approve
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setCustomMoveState({
                            pathname: image.pathname,
                            bucket: getBucketFromClassification(classification!.bucket),
                            folder: classification!.folder_name,
                          });
                        }}
                        disabled={processing}
                        className="w-8"
                        aria-label="Move to custom folder"
                      >
                        <Move className="w-3 h-3" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onSkip(image.pathname)}
                        disabled={processing}
                        className="w-8"
                        aria-label="Skip"
                      >
                        <X className="w-3 h-3" />
                      </Button>
                    </>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        );
      })}
    </div>
  );
}

function getBucketFromClassification(bucket: "FEMALE_NSFW" | "MALE_SFW"): "female-nsfw" | "male-sfw" {
  return bucket === "FEMALE_NSFW" ? "female-nsfw" : "male-sfw";
}