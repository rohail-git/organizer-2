"use client";

import { useState } from "react";
import { ChevronRight, FolderOpen, Plus, Hash, Sparkles } from "lucide-react";
import { Button } from "./ui/Button";
import { Card, CardContent, CardHeader } from "./ui/Card";
import { Select } from "./ui/Select";
import { Input } from "./ui/Input";
import { cn } from "@/lib/utils";
import type { Collection } from "@/lib/utils";

interface CollectionsPanelProps {
  collections: Collection[];
  selectedCollection: Collection | null;
  onSelectCollection: (collection: Collection | null) => void;
  onCreateCollection: (bucket: "female-nsfw" | "male-sfw", folder: string) => void;
  onFilterByCollection: (collection: Collection | null) => void;
  sortMode: "relevance" | "count" | "existing";
  onSortModeChange: (mode: "relevance" | "count" | "existing") => void;
  targetBucket: "female-nsfw" | "male-sfw";
  onTargetBucketChange: (bucket: "female-nsfw" | "male-sfw") => void;
  targetFolder: string;
  onTargetFolderChange: (folder: string) => void;
  existingFolders: string[];
  disabled?: boolean;
}

export function CollectionsPanel({
  collections,
  selectedCollection,
  onSelectCollection,
  onCreateCollection,
  onFilterByCollection,
  sortMode,
  onSortModeChange,
  targetBucket,
  onTargetBucketChange,
  targetFolder,
  onTargetFolderChange,
  existingFolders,
  disabled,
}: CollectionsPanelProps) {
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");

  const sortedCollections = [...collections].sort((a, b) => {
    if (sortMode === "count") return b.count - a.count;
    if (sortMode === "existing") return (b.exists ? 1 : 0) - (a.exists ? 1 : 0) || b.count - a.count;
    return b.score - a.score || b.count - a.count;
  });

  const femaleCollections = sortedCollections.filter((c) => c.bucket === "female-nsfw");
  const maleCollections = sortedCollections.filter((c) => c.bucket === "male-sfw");

  return (
    <Card variant="elevated" className="h-full flex flex-col min-w-[280px] max-w-[320px]">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-pink-500" />
            Collections
          </h2>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowCreateForm(!showCreateForm)}
            disabled={disabled}
            className="h-7 px-2"
          >
            <Plus className="w-3 h-3" />
          </Button>
        </div>

        {/* Sort Mode */}
        <Select
          value={sortMode}
          onChange={(e) => onSortModeChange(e.target.value as "relevance" | "count" | "existing")}
          className="mt-2"
          disabled={disabled}
        >
          <option value="relevance">Relevance + Count</option>
          <option value="count">Count (Amount)</option>
          <option value="existing">Existing / Popular</option>
        </Select>
      </CardHeader>

      <CardContent className="flex-1 overflow-y-auto p-0 space-y-1 px-2 pb-2">
        {/* Create Collection Form */}
        {showCreateForm && (
          <div className="space-y-2 p-2 border-b border-slate-800">
            <Select
              value={targetBucket}
              onChange={(e) => onTargetBucketChange(e.target.value as "female-nsfw" | "male-sfw")}
              disabled={disabled}
            >
              <option value="female-nsfw">Female / NSFW</option>
              <option value="male-sfw">Male / SFW</option>
            </Select>
            <div className="flex gap-2">
              <Input
                value={newFolderName || targetFolder}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="New folder name..."
                disabled={disabled}
                className="flex-1"
              />
              <Button
                size="sm"
                onClick={() => {
                  if (newFolderName.trim()) {
                    onCreateCollection(targetBucket, newFolderName.trim());
                    setShowCreateForm(false);
                    setNewFolderName("");
                  }
                }}
                disabled={disabled || !newFolderName.trim()}
                className="h-9"
              >
                Create
              </Button>
            </div>
          </div>
        )}

        {/* Female/NSFW Collections */}
        {femaleCollections.length > 0 && (
          <div className="px-2 pt-2 space-y-1 border-t border-slate-800">
            <div className="flex items-center gap-2 px-1 text-xs font-medium text-pink-400 uppercase tracking-wider">
              <Hash className="w-3 h-3" />
              Female / NSFW
            </div>
            {femaleCollections.map((collection) => (
              <CollectionItem
                key={`${collection.bucket}-${collection.folder}`}
                collection={collection}
                isSelected={selectedCollection?.bucket === collection.bucket && selectedCollection?.folder === collection.folder}
                onClick={() => onSelectCollection(collection)}
                onFilterClick={() => onFilterByCollection(
                  selectedCollection?.bucket === collection.bucket && selectedCollection?.folder === collection.folder
                    ? null
                    : collection
                )}
              />
            ))}
          </div>
        )}

        {/* Male/SFW Collections */}
        {maleCollections.length > 0 && (
          <div className="px-2 pt-2 space-y-1 border-t border-slate-800">
            <div className="flex items-center gap-2 px-1 text-xs font-medium text-blue-400 uppercase tracking-wider">
              <Hash className="w-3 h-3" />
              Male / SFW
            </div>
            {maleCollections.map((collection) => (
              <CollectionItem
                key={`${collection.bucket}-${collection.folder}`}
                collection={collection}
                isSelected={selectedCollection?.bucket === collection.bucket && selectedCollection?.folder === collection.folder}
                onClick={() => onSelectCollection(collection)}
                onFilterClick={() => onFilterByCollection(
                  selectedCollection?.bucket === collection.bucket && selectedCollection?.folder === collection.folder
                    ? null
                    : collection
                )}
              />
            ))}
          </div>
        )}

        {collections.length === 0 && (
          <div className="px-4 py-8 text-center text-slate-500 text-sm">
            <FolderOpen className="w-8 h-8 mx-auto mb-2 opacity-30" />
            <p>No collections yet</p>
            <p className="text-xs mt-1">Classify images to create collections</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function CollectionItem({
  collection,
  isSelected,
  onClick,
  onFilterClick,
}: {
  collection: Collection;
  isSelected: boolean;
  onClick: () => void;
  onFilterClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "w-full text-left p-2 rounded-lg transition-colors flex items-center gap-2",
        isSelected
          ? "bg-pink-600/20 border border-pink-500/30"
          : "hover:bg-slate-800/50"
      )}
    >
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 text-sm font-medium text-slate-100 truncate">
          <span className="truncate">{collection.folder}</span>
          {collection.exists && (
            <span className="flex-shrink-0 px-1.5 py-0.5 text-[10px] font-medium bg-slate-700 text-slate-300 rounded">
              Existing
            </span>
          )}
          {!collection.exists && (
            <span className="flex-shrink-0 px-1.5 py-0.5 text-[10px] font-medium bg-pink-600/30 text-pink-300 rounded">
              New
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
          <span>{collection.count} images</span>
          <span className="text-slate-600">·</span>
          <span>Score: {collection.score.toFixed(1)}</span>
        </div>
      </div>
      <button
        onClick={(e) => {
          e.stopPropagation();
          onFilterClick();
        }}
        className={cn(
          "p-1 rounded transition-colors flex-shrink-0",
          isSelected ? "text-pink-400 bg-pink-600/20" : "text-slate-500 hover:text-slate-300 hover:bg-slate-800"
        )}
        aria-label={isSelected ? "Clear filter" : "Filter by this collection"}
      >
        <ChevronRight className="w-4 h-4" />
      </button>
    </button>
  );
}